import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { handleApiRequest } from './api.ts';
import { createNodeSqlExecutor } from './nodeSqliteAdapter.ts';
import { SadaqaRepository } from './repository.ts';
import { parseCsvToGrid } from '../src/utils/sheetSyncLogic.ts';

function createSerializedRunner() {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const next = tail.then(task, task);
    tail = next.catch(() => {});
    return next;
  };
}

function makeTempDbPath(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `sadaqa-${prefix}-`));
  return path.join(dir, 'test.sqlite');
}

function cleanupTempDb(dbPath: string): void {
  const dir = path.dirname(dbPath);
  fs.rmSync(dir, { recursive: true, force: true });
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    idx = idx * 26 + (upper.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function gridToCsv(grid: string[][]): string {
  return grid
    .map((row) =>
      row
        .map((cell) => {
          const s = String(cell ?? '');
          if (s.includes(',') || s.includes('"') || s.includes('\n')) {
            return `"${s.replace(/"/g, '""')}"`;
          }
          return s;
        })
        .join(',')
    )
    .join('\n');
}

function createFakeGoogleSheetsFetch(initialGrid: string[][], tabName = 'Venerdì') {
  const grid: string[][] = initialGrid.map((r) => [...r]);
  let batchUpdateCalls = 0;

  const fetchImpl: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(urlStr);

    // Public CSV export endpoint
    if (url.hostname === 'docs.google.com' && url.pathname.includes('/export')) {
      return new Response(gridToCsv(grid), {
        status: 200,
        headers: { 'Content-Type': 'text/csv; charset=utf-8' },
      });
    }

    // Google Sheets v4 API endpoints
    if (url.hostname === 'sheets.googleapis.com') {
      const auth = new Headers(init?.headers).get('authorization');
      if (!auth || !auth.startsWith('Bearer ')) {
        return new Response(JSON.stringify({ error: { message: 'Missing bearer token' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Batch update values
      if (url.pathname.endsWith('/values:batchUpdate') && (init?.method || 'GET').toUpperCase() === 'POST') {
        batchUpdateCalls++;
        const payload = JSON.parse(String(init?.body || '{}')) as {
          data?: { range: string; values: (string | number)[][] }[];
        };
        for (const item of payload.data || []) {
          const rangePart = item.range.includes('!') ? item.range.split('!')[1] : item.range;
          const startMatch = rangePart.match(/^([A-Za-z]+)(\d+)/);
          if (!startMatch) continue;
          const colStart = colLettersToIndex(startMatch[1]);
          const rowStart = parseInt(startMatch[2], 10) - 1;
          for (let r = 0; r < (item.values || []).length; r++) {
            const targetRow = rowStart + r;
            while (grid.length <= targetRow) grid.push([]);
            for (let c = 0; c < item.values[r].length; c++) {
              const targetCol = colStart + c;
              while (grid[targetRow].length <= targetCol) grid[targetRow].push('');
              grid[targetRow][targetCol] = String(item.values[r][c] ?? '');
            }
          }
        }
        return new Response(JSON.stringify({ totalUpdatedCells: (payload.data || []).length }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Read tab values
      if (url.pathname.includes('/values/')) {
        return new Response(JSON.stringify({ values: grid.map((r) => [...r]) }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Metadata inspect
      return new Response(
        JSON.stringify({
          properties: { title: 'Foglio Distribuzione Team Sadaqa' },
          sheets: [
            { properties: { title: 'Mercoledì' } },
            { properties: { title: tabName } },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    throw new Error(`Unexpected external fetch in test: ${urlStr}`);
  };

  return {
    fetchImpl,
    getGrid: () => grid,
    getBatchUpdateCalls: () => batchUpdateCalls,
  };
}

test('GET /api/state returns strict JSON with zero PII/token leaks and /api/unknown returns 404 JSON', async () => {
  const dbPath = makeTempDbPath('public-state');
  const adapter = createNodeSqlExecutor(dbPath);
  const repo = new SadaqaRepository(adapter.executor);
  const runSerialized = createSerializedRunner();

  try {
    // Create an anonymous pledge first
    const createRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/pledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          distributionId: 'friday',
          volunteerName: 'Nome Segreto Reale',
          isAnonymous: true,
          items: [{ productId: 'panini', productName: 'Panini farciti', quantity: 10, unit: 'pz' }],
        }),
      }),
      repo,
      { runSerialized }
    );
    assert.equal(createRes.status, 200);
    const createdJson = (await createRes.json()) as any;
    assert.ok(typeof createdJson.ownerToken === 'string' && createdJson.ownerToken.length >= 24);

    // Fetch public state
    const stateRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/state?day=friday'),
      repo,
      { runSerialized }
    );
    assert.equal(stateRes.status, 200);
    assert.ok((stateRes.headers.get('content-type') || '').includes('application/json'));

    const rawText = await stateRes.text();
    const state = JSON.parse(rawText);
    assert.ok(Array.isArray(state.products) && state.products.length > 0);
    assert.ok(Array.isArray(state.pledges) && state.pledges.length > 0);

    // Verify ZERO sensitive fields leaked
    assert.equal(rawText.includes(createdJson.ownerToken), false, 'ownerToken must never appear in /api/state');
    assert.equal(rawText.includes('userToken'), false, 'userToken key must never appear in /api/state');
    assert.equal(rawText.includes('adminPassword'), false, 'adminPassword must never appear in /api/state');
    assert.equal(rawText.includes('Nome Segreto Reale'), false, 'anonymous volunteer name must be masked');
    assert.equal(rawText.includes('volunteersRegistry'), false, 'private volunteersRegistry must not be in /api/state');

    const anonPledge = state.pledges.find((p: any) => p.id === createdJson.pledge.id);
    assert.equal(anonPledge.volunteerName, 'Volontario Anonimo');

    // Suggest volunteers exposes ONLY id + displayName (no phone/notes)
    const suggestRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/volunteers-suggest?q=Volontario'),
      repo,
      { runSerialized }
    );
    assert.equal(suggestRes.status, 200);
    const suggestions = (await suggestRes.json()) as any[];
    assert.ok(suggestions.length > 0);
    for (const s of suggestions) {
      assert.deepEqual(Object.keys(s).sort(), ['displayName', 'id']);
    }

    // Unknown API endpoint returns strict 404 JSON (never HTML)
    const notFoundRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/does-not-exist'),
      repo,
      { runSerialized }
    );
    assert.equal(notFoundRes.status, 404);
    assert.ok((notFoundRes.headers.get('content-type') || '').includes('application/json'));
  } finally {
    adapter.close();
    cleanupTempDb(dbPath);
  }
});

test('Admin auth lifecycle: first-run setup, session token protection, logout, and ADMIN_PASSWORD secret override', async () => {
  const dbPath = makeTempDbPath('admin-auth');
  const adapter = createNodeSqlExecutor(dbPath);
  const repo = new SadaqaRepository(adapter.executor);
  const runSerialized = createSerializedRunner();

  try {
    // 1. Initially unconfigured when ADMIN_PASSWORD env is unset
    const status0 = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/status'),
      repo,
      { runSerialized }
    );
    const status0Json = (await status0.json()) as any;
    assert.equal(status0Json.setupRequired, true);
    assert.equal(status0Json.configured, false);

    // Protected routes reject unauthenticated requests
    const unauthAdmin = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/data'),
      repo,
      { runSerialized }
    );
    assert.equal(unauthAdmin.status, 401);

    const unauthSheetCfg = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/sheets/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spreadsheetId: '1AbCdEfGhIjKlMnOpQrStUvWxYz12345' }),
      }),
      repo,
      { runSerialized }
    );
    assert.equal(unauthSheetCfg.status, 401);

    // 2. Weak password rejected
    const weakSetup = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'short' }),
      }),
      repo,
      { runSerialized }
    );
    assert.equal(weakSetup.status, 400);

    // 3. Valid first-run setup succeeds and issues session token
    const setupRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'InitialStrongPassword!2026' }),
      }),
      repo,
      { runSerialized }
    );
    assert.equal(setupRes.status, 200);
    const setupJson = (await setupRes.json()) as any;
    assert.ok(setupJson.token && setupJson.token.length >= 32);

    // 4. Second setup attempt is locked (403)
    const secondSetup = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'AttackerPassword!9999' }),
      }),
      repo,
      { runSerialized }
    );
    assert.equal(secondSetup.status, 403);

    // 5. Session token unlocks /api/admin/data and /api/sheets/config
    const adminDataRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/data', {
        headers: { 'x-admin-auth': setupJson.token },
      }),
      repo,
      { runSerialized }
    );
    assert.equal(adminDataRes.status, 200);
    const adminData = (await adminDataRes.json()) as any;
    assert.ok(Array.isArray(adminData.volunteersRegistry));

    // 6. Logout revokes token immediately
    const logoutRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/logout', {
        method: 'POST',
        headers: { 'x-admin-auth': setupJson.token },
      }),
      repo,
      { runSerialized }
    );
    assert.equal(logoutRes.status, 200);

    const afterLogout = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/data', {
        headers: { 'x-admin-auth': setupJson.token },
      }),
      repo,
      { runSerialized }
    );
    assert.equal(afterLogout.status, 401);

    // 7. Server secret ADMIN_PASSWORD overrides claimed password hash
    const wrongLoginWithEnv = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'InitialStrongPassword!2026' }),
      }),
      repo,
      { runSerialized, adminPassword: 'SecretFromCloudflare!99' }
    );
    assert.equal(wrongLoginWithEnv.status, 401);

    const rightLoginWithEnv = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'SecretFromCloudflare!99' }),
      }),
      repo,
      { runSerialized, adminPassword: 'SecretFromCloudflare!99' }
    );
    assert.equal(rightLoginWithEnv.status, 200);
    const loginJson = (await rightLoginWithEnv.json()) as any;
    assert.ok(loginJson.token);
  } finally {
    adapter.close();
    cleanupTempDb(dbPath);
  }
});

test('Pledge CRUD enforces server-side ownership and allows admin override', async () => {
  const dbPath = makeTempDbPath('pledge-ownership');
  const adapter = createNodeSqlExecutor(dbPath);
  const repo = new SadaqaRepository(adapter.executor);
  const runSerialized = createSerializedRunner();
  const envPass = 'AdminOverridePass!2026';

  try {
    // Create pledge
    const postRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/pledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          distributionId: 'wednesday',
          volunteerName: 'Youssef M.',
          isAnonymous: false,
          items: [{ productId: 'acqua', productName: 'Acqua 0,5L', quantity: 24, unit: 'bottiglie' }],
        }),
      }),
      repo,
      { runSerialized, adminPassword: envPass }
    );
    const { pledge, ownerToken } = (await postRes.json()) as any;

    // Non-owner edit -> 403
    const badPut = await handleApiRequest(
      new Request(`https://team-sadaqa.test/api/pledge/${pledge.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-pledge-token': 'wrong-token-value-123456',
        },
        body: JSON.stringify({
          items: [{ productId: 'acqua', productName: 'Acqua 0,5L', quantity: 99, unit: 'bottiglie' }],
        }),
      }),
      repo,
      { runSerialized, adminPassword: envPass }
    );
    assert.equal(badPut.status, 403);

    // Non-owner delete -> 403
    const badDelete = await handleApiRequest(
      new Request(`https://team-sadaqa.test/api/pledge/${pledge.id}`, {
        method: 'DELETE',
      }),
      repo,
      { runSerialized, adminPassword: envPass }
    );
    assert.equal(badDelete.status, 403);

    // Owner edit -> 200
    const goodPut = await handleApiRequest(
      new Request(`https://team-sadaqa.test/api/pledge/${pledge.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-pledge-token': ownerToken,
        },
        body: JSON.stringify({
          items: [{ productId: 'acqua', productName: 'Acqua 0,5L', quantity: 48, unit: 'bottiglie' }],
        }),
      }),
      repo,
      { runSerialized, adminPassword: envPass }
    );
    assert.equal(goodPut.status, 200);
    const updated = (await goodPut.json()) as any;
    assert.equal(updated.pledge.items[0].quantity, 48);

    // Admin login & delete any pledge -> 200
    const loginRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: envPass }),
      }),
      repo,
      { runSerialized, adminPassword: envPass }
    );
    const { token: adminToken } = (await loginRes.json()) as any;

    const adminDelete = await handleApiRequest(
      new Request(`https://team-sadaqa.test/api/pledge/${pledge.id}`, {
        method: 'DELETE',
        headers: { 'x-admin-auth': adminToken },
      }),
      repo,
      { runSerialized, adminPassword: envPass }
    );
    assert.equal(adminDelete.status, 200);
  } finally {
    adapter.close();
    cleanupTempDb(dbPath);
  }
});

test('SQLite persistence survives full database close & restart', async () => {
  const dbPath = makeTempDbPath('restart-persistence');
  const runSerialized = createSerializedRunner();
  const envPass = 'RestartSecret!2026';

  let savedPledgeId = '';
  let savedOwnerToken = '';
  let savedAdminSession = '';

  // Phase 1: write data & close DB
  {
    const adapter1 = createNodeSqlExecutor(dbPath);
    const repo1 = new SadaqaRepository(adapter1.executor);

    const loginRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: envPass }),
      }),
      repo1,
      { runSerialized, adminPassword: envPass }
    );
    savedAdminSession = ((await loginRes.json()) as any).token;

    const pledgeRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/pledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          distributionId: 'friday',
          volunteerName: 'Amina Persistente',
          isAnonymous: false,
          items: [{ productId: 'succhi', productName: 'Succhi di frutta', quantity: 30, unit: 'pz' }],
        }),
      }),
      repo1,
      { runSerialized, adminPassword: envPass }
    );
    const pJson = (await pledgeRes.json()) as any;
    savedPledgeId = pJson.pledge.id;
    savedOwnerToken = pJson.ownerToken;

    await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-auth': savedAdminSession,
        },
        body: JSON.stringify({
          settings: { noticeBanner: 'Avviso persistito dopo riavvio' },
        }),
      }),
      repo1,
      { runSerialized, adminPassword: envPass }
    );

    adapter1.close();
  }

  // Phase 2: reopen brand-new instance on same SQLite file
  {
    const adapter2 = createNodeSqlExecutor(dbPath);
    const repo2 = new SadaqaRepository(adapter2.executor);
    try {
      const stateRes = await handleApiRequest(
        new Request('https://team-sadaqa.test/api/state?day=friday'),
        repo2,
        { runSerialized, adminPassword: envPass }
      );
      const state = (await stateRes.json()) as any;
      assert.equal(state.settings.noticeBanner, 'Avviso persistito dopo riavvio');
      const found = state.pledges.find((p: any) => p.id === savedPledgeId);
      assert.ok(found, 'Pledge must survive restart');
      assert.equal(found.volunteerName, 'Amina Persistente');
      assert.equal(found.items[0].quantity, 30);

      // Admin session survived restart
      const adminRes = await handleApiRequest(
        new Request('https://team-sadaqa.test/api/admin/data', {
          headers: { 'x-admin-auth': savedAdminSession },
        }),
        repo2,
        { runSerialized, adminPassword: envPass }
      );
      assert.equal(adminRes.status, 200);

      // Pledge owner token hash survived restart
      const editRes = await handleApiRequest(
        new Request(`https://team-sadaqa.test/api/pledge/${savedPledgeId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'x-pledge-token': savedOwnerToken,
          },
          body: JSON.stringify({
            items: [{ productId: 'succhi', productName: 'Succhi di frutta', quantity: 36, unit: 'pz' }],
          }),
        }),
        repo2,
        { runSerialized, adminPassword: envPass }
      );
      assert.equal(editRes.status, 200);
    } finally {
      adapter2.close();
      cleanupTempDb(dbPath);
    }
  }
});

test('Concurrent writes preserve every pledge without data loss', async () => {
  const dbPath = makeTempDbPath('concurrency');
  const adapter = createNodeSqlExecutor(dbPath);
  const repo = new SadaqaRepository(adapter.executor);
  const runSerialized = createSerializedRunner();

  try {
    const count = 12;
    const responses = await Promise.all(
      Array.from({ length: count }, (_, idx) =>
        handleApiRequest(
          new Request('https://team-sadaqa.test/api/pledge', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              distributionId: 'friday',
              volunteerName: `Volontario Concorrente ${idx + 1}`,
              isAnonymous: false,
              items: [{ productId: 'banane', productName: 'Banane', quantity: 5, unit: 'pz' }],
            }),
          }),
          repo,
          { runSerialized }
        )
      )
    );

    for (const res of responses) {
      assert.equal(res.status, 200);
    }

    const stateRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/state?day=friday'),
      repo,
      { runSerialized }
    );
    const state = (await stateRes.json()) as any;
    const concurrentPledges = state.pledges.filter((p: any) =>
      p.volunteerName.startsWith('Volontario Concorrente ')
    );
    assert.equal(concurrentPledges.length, count);
    const totalBananas = concurrentPledges.reduce(
      (sum: number, p: any) => sum + p.items[0].quantity,
      0
    );
    assert.equal(totalBananas, count * 5);
  } finally {
    adapter.close();
    cleanupTempDb(dbPath);
  }
});

test('Admin snapshot import migrates legacy data safely while ignoring adminPassword and hashing legacy userToken', async () => {
  const dbPath = makeTempDbPath('snapshot-import');
  const adapter = createNodeSqlExecutor(dbPath);
  const repo = new SadaqaRepository(adapter.executor);
  const runSerialized = createSerializedRunner();
  const envPass = 'ProductionSecret!2026';

  try {
    const loginRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: envPass }),
      }),
      repo,
      { runSerialized, adminPassword: envPass }
    );
    const { token: adminToken } = (await loginRes.json()) as any;

    const legacySnapshot = {
      adminPassword: 'OLD_LEAKED_PASSWORD',
      currentDistribution: 'friday',
      volunteersRegistry: [
        {
          id: 'vol-legacy-1',
          firstName: 'Karim',
          lastName: 'Rossi',
          phone: '+393330001111',
          notes: 'Storico',
          createdAt: '2026-01-10',
        },
      ],
      pledges: [
        {
          id: 'pledge-legacy-1',
          distributionId: 'friday',
          volunteerName: 'Karim R.',
          isAnonymous: false,
          notes: 'Dal backup',
          createdAt: '2026-01-11T10:00:00.000Z',
          userToken: 'legacy-device-secret-token-1234',
          items: [{ productId: 'panini', productName: 'Panini farciti', quantity: 25, unit: 'pz' }],
        },
      ],
    };

    const importRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/import-snapshot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-auth': adminToken,
        },
        body: JSON.stringify(legacySnapshot),
      }),
      repo,
      { runSerialized, adminPassword: envPass }
    );
    assert.equal(importRes.status, 200);
    const importJson = (await importRes.json()) as any;
    assert.equal(importJson.volunteersImported, 1);
    assert.equal(importJson.pledgesImported, 1);

    // Public state must NOT leak legacy phone or legacy userToken
    const stateText = await (
      await handleApiRequest(new Request('https://team-sadaqa.test/api/state?day=friday'), repo, {
        runSerialized,
        adminPassword: envPass,
      })
    ).text();
    assert.equal(stateText.includes('3330001111'), false);
    assert.equal(stateText.includes('legacy-device-secret-token-1234'), false);

    // Legacy userToken was hashed -> original volunteer can still edit their imported pledge
    const legacyOwnerEdit = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/pledge/pledge-legacy-1', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-pledge-token': 'legacy-device-secret-token-1234',
        },
        body: JSON.stringify({
          items: [{ productId: 'panini', productName: 'Panini farciti', quantity: 30, unit: 'pz' }],
        }),
      }),
      repo,
      { runSerialized, adminPassword: envPass }
    );
    assert.equal(legacyOwnerEdit.status, 200);

    // Old leaked password must NOT work
    const badLogin = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'OLD_LEAKED_PASSWORD' }),
      }),
      repo,
      { runSerialized, adminPassword: envPass }
    );
    assert.equal(badLogin.status, 401);
  } finally {
    adapter.close();
    cleanupTempDb(dbPath);
  }
});

test('Bilateral Google Sheets sync: pull, concurrent push-pledge, owner update/delete, and push-pending', async () => {
  const dbPath = makeTempDbPath('sheets-sync');
  const adapter = createNodeSqlExecutor(dbPath);
  const repo = new SadaqaRepository(adapter.executor);
  const runSerialized = createSerializedRunner();
  const envPass = 'SheetsAdminPass!2026';

  const csvFixturePath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Distribuzione_Venerd___37992f1b'
  );
  const initialGrid = parseCsvToGrid(fs.readFileSync(csvFixturePath, 'utf-8'));
  const fakeSheets = createFakeGoogleSheetsFetch(initialGrid, 'Venerdì');
  const spreadsheetId = '1TestTeamSadaqaSheetId1234567890';

  try {
    // Admin login
    const loginRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: envPass }),
      }),
      repo,
      { runSerialized, adminPassword: envPass, fetchImpl: fakeSheets.fetchImpl }
    );
    const { token: adminToken } = (await loginRes.json()) as any;

    // 1. Configure Sheet (requires admin session)
    const cfgRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/sheets/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-auth': adminToken,
        },
        body: JSON.stringify({
          spreadsheetId,
          spreadsheetTitle: 'Distribuzione Team Sadaqa',
          wednesdayTabName: 'Mercoledì',
          fridayTabName: 'Venerdì',
          autoSyncEnabled: true,
        }),
      }),
      repo,
      { runSerialized, adminPassword: envPass, fetchImpl: fakeSheets.fetchImpl }
    );
    assert.equal(cfgRes.status, 200);

    // 2. Pull from real CSV fixture into SQLite
    const pullRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/sheets/pull', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer fake-oauth-token',
        },
        body: JSON.stringify({ distributionId: 'friday', force: true }),
      }),
      repo,
      { runSerialized, adminPassword: envPass, fetchImpl: fakeSheets.fetchImpl }
    );
    assert.equal(pullRes.status, 200);
    const pullJson = (await pullRes.json()) as any;
    assert.equal(pullJson.mode, 'oauth');
    assert.ok(pullJson.syncedPledges > 0, 'Should import real pledges from fixture');

    // 3. Concurrent bilateral pushes must serialize and never overwrite each other's cells
    const pushResults = await Promise.all(
      ['Sara B.', 'Omar T.', 'Nadia K.'].map((name) =>
        handleApiRequest(
          new Request('https://team-sadaqa.test/api/sheets/push-pledge', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer fake-oauth-token',
            },
            body: JSON.stringify({
              distributionId: 'friday',
              volunteerName: name,
              isAnonymous: false,
              items: [{ productId: 'bread', productName: 'Pane (senza alcol)', quantity: 10, unit: 'pz' }],
            }),
          }),
          repo,
          { runSerialized, adminPassword: envPass, fetchImpl: fakeSheets.fetchImpl }
        ).then((r) => r.json() as Promise<any>)
      )
    );

    const assignedRanges = new Set<string>();
    for (const res of pushResults) {
      assert.equal(res.success, true);
      assert.ok(res.ownerToken);
      const refs = res.pledge.sheetRowRefs || [];
      assert.ok(refs.length > 0);
      for (const ref of refs) {
        assert.equal(assignedRanges.has(ref.range), false, `Range collision detected: ${ref.range}`);
        assignedRanges.add(ref.range);
      }
    }

    // 4. Ownership check on bilateral sheet update
    const saraPledge = pushResults[0].pledge;
    const saraToken = pushResults[0].ownerToken;

    const forbiddenUpdate = await handleApiRequest(
      new Request(`https://team-sadaqa.test/api/sheets/update-pledge/${encodeURIComponent(saraPledge.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer fake-oauth-token',
          'x-pledge-token': 'someone-elses-token-999',
        },
        body: JSON.stringify({
          items: [{ productId: 'bread', productName: 'Pane (senza alcol)', quantity: 99, unit: 'pz' }],
        }),
      }),
      repo,
      { runSerialized, adminPassword: envPass, fetchImpl: fakeSheets.fetchImpl }
    );
    assert.equal(forbiddenUpdate.status, 403);

    const allowedUpdate = await handleApiRequest(
      new Request(`https://team-sadaqa.test/api/sheets/update-pledge/${encodeURIComponent(saraPledge.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer fake-oauth-token',
          'x-pledge-token': saraToken,
        },
        body: JSON.stringify({
          items: [{ productId: 'bread', productName: 'Pane (senza alcol)', quantity: 22, unit: 'pz' }],
        }),
      }),
      repo,
      { runSerialized, adminPassword: envPass, fetchImpl: fakeSheets.fetchImpl }
    );
    assert.equal(allowedUpdate.status, 200);
    const updatedState = ((await allowedUpdate.json()) as any).state;
    const updatedSara = updatedState.pledges.find((p: any) => p.volunteerName === 'Sara B.');
    assert.ok(updatedSara);
    assert.equal(updatedSara.items.find((i: any) => i.productId === 'bread')?.quantity, 22);

    // 5. Bilateral delete clears Sheet cells & removes pledge from SQLite
    const delRes = await handleApiRequest(
      new Request(`https://team-sadaqa.test/api/sheets/delete-pledge/${encodeURIComponent(updatedSara.id)}`, {
        method: 'DELETE',
        headers: {
          Authorization: 'Bearer fake-oauth-token',
          'x-pledge-token': saraToken,
        },
      }),
      repo,
      { runSerialized, adminPassword: envPass, fetchImpl: fakeSheets.fetchImpl }
    );
    assert.equal(delRes.status, 200);
    const afterDelState = ((await delRes.json()) as any).state;
    assert.equal(
      afterDelState.pledges.some((p: any) => p.volunteerName === 'Sara B.'),
      false
    );

    // 6. Pending local pledge (submitted without Google OAuth) flushes via push-pending
    const offlinePledgeRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/pledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          distributionId: 'friday',
          volunteerName: 'Bilal Pending',
          isAnonymous: false,
          items: [{ productId: 'water', productName: 'Acqua', quantity: 18, unit: 'bottigliette' }],
        }),
      }),
      repo,
      { runSerialized, adminPassword: envPass, fetchImpl: fakeSheets.fetchImpl }
    );
    assert.equal(offlinePledgeRes.status, 200);
    assert.equal(((await offlinePledgeRes.json()) as any).pledge.pendingSheetSync, true);

    const flushRes = await handleApiRequest(
      new Request('https://team-sadaqa.test/api/sheets/push-pending', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer fake-oauth-token',
        },
        body: JSON.stringify({ distributionId: 'friday' }),
      }),
      repo,
      { runSerialized, adminPassword: envPass, fetchImpl: fakeSheets.fetchImpl }
    );
    assert.equal(flushRes.status, 200);
    const flushJson = (await flushRes.json()) as any;
    assert.equal(flushJson.pushedCount, 1);
    assert.equal(flushJson.state.pendingSheetSyncCount, 0);
    assert.ok(flushJson.state.pledges.some((p: any) => p.volunteerName === 'Bilal Pending'));
  } finally {
    adapter.close();
    cleanupTempDb(dbPath);
  }
});

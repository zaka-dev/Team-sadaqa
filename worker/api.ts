import type { DistributionDay, PledgeItem, SheetCellRef } from '../src/types/index.ts';
import {
  buildSheetAppendUpdates,
  buildSheetClearUpdates,
  detectDistributionTabs,
  extractSpreadsheetId,
} from '../src/utils/sheetSyncLogic.ts';
import type { SheetValueUpdate } from '../src/utils/sheetSyncLogic.ts';
import {
  batchUpdateSheetCells,
  fetchPublicSheetTabGrid,
  fetchSheetTabGrid,
  fetchSpreadsheetMetadata,
  GoogleSheetsApiError,
} from './googleSheets.ts';
import type { SadaqaRepository } from './repository.ts';

export interface ApiHandlerOptions {
  adminPassword?: string;
  runSerialized: <T>(task: () => Promise<T>) => Promise<T>;
  fetchImpl?: typeof fetch;
  publicPullThrottleMs?: number;
}

const DEFAULT_PUBLIC_PULL_THROTTLE_MS = 15_000;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function readJsonBody<T = Record<string, any>>(request: Request): Promise<T | null> {
  try {
    const text = await request.text();
    if (!text) return {} as T;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+([^\s\r\n]+)$/);
  return match ? match[1] : null;
}

function extractAdminToken(request: Request): string | null {
  const explicit =
    request.headers.get('x-admin-auth') || request.headers.get('x-admin-session');
  if (explicit && explicit.trim()) return explicit.trim();
  return null;
}

function extractPledgeOwnerToken(
  request: Request,
  bodyToken?: unknown,
  url?: URL
): string | null {
  const fromHeader = request.headers.get('x-pledge-token');
  if (fromHeader && fromHeader.trim()) return fromHeader.trim();
  if (typeof bodyToken === 'string' && bodyToken.trim()) return bodyToken.trim();
  const fromQuery = url?.searchParams.get('userToken');
  if (fromQuery && fromQuery.trim()) return fromQuery.trim();
  return null;
}

function columnLettersToIndex(letters: string): number {
  let idx = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    idx = idx * 26 + (upper.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function applyUpdatesToLocalGrid(
  grid: string[][],
  refs: SheetCellRef[],
  updates: SheetValueUpdate[]
): void {
  for (let i = 0; i < refs.length; i++) {
    const ref = refs[i];
    const upd = updates[i];
    if (!ref || !upd || !upd.values[0]) continue;
    const rowIdx = ref.rowIndex - 1;
    while (grid.length <= rowIdx) grid.push([]);
    const startColMatch = ref.range.match(/^([A-Za-z]+)/);
    const colStart = startColMatch ? columnLettersToIndex(startColMatch[1]) : 0;
    for (let c = 0; c < upd.values[0].length; c++) {
      while (grid[rowIdx].length <= colStart + c) grid[rowIdx].push('');
      grid[rowIdx][colStart + c] = String(upd.values[0][c]);
    }
  }
}

function normalizePledgeItems(rawItems: unknown): PledgeItem[] {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .filter((it: any) => Number(it?.quantity) > 0 && typeof it?.productName === 'string' && it.productName.trim())
    .map((it: any) => ({
      productId:
        typeof it.productId === 'string' && it.productId.trim()
          ? it.productId.trim()
          : `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productName: String(it.productName).trim().slice(0, 120),
      quantity: Math.min(10000, Number(it.quantity)),
      unit: typeof it.unit === 'string' && it.unit.trim() ? it.unit.trim().slice(0, 30) : 'pz',
      isCustom: Boolean(it.isCustom),
    }));
}

export async function handleApiRequest(
  request: Request,
  repo: SadaqaRepository,
  options: ApiHandlerOptions
): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();
  const fetchImpl = options.fetchImpl ?? fetch;
  const publicPullThrottleMs = options.publicPullThrottleMs ?? DEFAULT_PUBLIC_PULL_THROTTLE_MS;

  const isAdminSessionValid = async (): Promise<boolean> => {
    const adminToken = extractAdminToken(request);
    return repo.validateAdminSession(adminToken);
  };

  try {
    // =========================================================================
    // PUBLIC VOLUNTEER ENDPOINTS
    // =========================================================================

    // 1. GET /api/state (never exposes tokens, phone numbers, or private registry)
    if (method === 'GET' && pathname === '/api/state') {
      const settings = repo.getSettings();
      const cfg = settings.sheetSync;
      const now = Date.now();
      const lastPull = repo.getLastPublicPullAt();

      if (
        cfg?.spreadsheetId &&
        cfg.autoSyncEnabled !== false &&
        now - lastPull >= publicPullThrottleMs
      ) {
        repo.setLastPublicPullAt(now);
        const requestedDay = url.searchParams.get('day');
        const days: DistributionDay[] =
          requestedDay === 'wednesday' || requestedDay === 'friday'
            ? [requestedDay]
            : ['wednesday', 'friday'];

        try {
          await options.runSerialized(async () => {
            for (const day of days) {
              const tabName = day === 'wednesday' ? cfg.wednesdayTabName : cfg.fridayTabName;
              if (!tabName) continue;
              const grid = await fetchPublicSheetTabGrid(cfg.spreadsheetId, tabName, fetchImpl);
              if (grid) {
                repo.applyParsedSheet(day, grid, tabName);
              }
            }
          });
        } catch {
          // Non-fatal: always serve latest SQLite state
        }
      }

      return jsonResponse(repo.getPublicState());
    }

    // 2. GET /api/volunteers-suggest (returns ONLY id + displayName e.g. "Mario R.")
    if (method === 'GET' && pathname === '/api/volunteers-suggest') {
      const q = url.searchParams.get('q') || '';
      return jsonResponse(repo.suggestVolunteers(q));
    }

    // 3. POST /api/pledge (zero-login volunteer pledge, issues secret ownerToken once)
    if (method === 'POST' && pathname === '/api/pledge') {
      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: 'Corpo JSON non valido.' }, 400);

      const { distributionId, volunteerName, isAnonymous, items, notes, userToken, volunteerId } = body;
      if (
        (distributionId !== 'wednesday' && distributionId !== 'friday') ||
        typeof volunteerName !== 'string' ||
        !volunteerName.trim()
      ) {
        return jsonResponse(
          { error: 'Dati incompleti: specifica nome e distribuzione valida.' },
          400
        );
      }

      const validItems = normalizePledgeItems(items);
      if (validItems.length === 0) {
        return jsonResponse(
          { error: 'Inserisci una quantità valida maggiore di zero.' },
          400
        );
      }

      const { pledge, ownerToken } = await repo.createPledge({
        distributionId,
        volunteerId: typeof volunteerId === 'string' ? volunteerId : undefined,
        volunteerName: volunteerName.trim().slice(0, 100),
        isAnonymous: Boolean(isAnonymous),
        notes: typeof notes === 'string' ? notes.trim().slice(0, 300) : '',
        items: validItems,
        providedOwnerToken: typeof userToken === 'string' ? userToken : undefined,
      });

      return jsonResponse({
        success: true,
        pledge,
        ownerToken,
        message: 'Jazak Allahu Khairan! Il tuo contributo è stato registrato.',
      });
    }

    // 4. PUT /api/pledge/:id (strict server-side ownership or admin session verification)
    const pledgePutMatch = pathname.match(/^\/api\/pledge\/([^/]+)$/);
    if (method === 'PUT' && pledgePutMatch) {
      const id = decodeURIComponent(pledgePutMatch[1]);
      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: 'Corpo JSON non valido.' }, 400);

      const existing = repo.getPledgeRowById(id);
      if (!existing) {
        return jsonResponse({ error: 'Impegno non trovato.' }, 404);
      }

      const isAdmin = await isAdminSessionValid();
      const callerToken = extractPledgeOwnerToken(request, body.userToken, url);
      const authorized = await repo.verifyPledgeOwnership(existing, callerToken, isAdmin);
      if (!authorized) {
        return jsonResponse(
          { error: 'Non autorizzato a modificare questo contributo.' },
          403
        );
      }

      const nextItems =
        body.items !== undefined ? normalizePledgeItems(body.items) : undefined;
      if (body.items !== undefined && (!nextItems || nextItems.length === 0)) {
        return jsonResponse(
          { error: 'Inserisci almeno un prodotto con quantità valida.' },
          400
        );
      }

      const hasSheet = Boolean(
        repo.getConfiguredTabForDay(
          existing.distribution_id === 'wednesday' ? 'wednesday' : 'friday'
        )
      );

      const updated = repo.updatePledgeRow(id, {
        volunteerName: typeof body.volunteerName === 'string' ? body.volunteerName : undefined,
        isAnonymous: typeof body.isAnonymous === 'boolean' ? body.isAnonymous : undefined,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
        items: nextItems,
        pendingSheetSync: hasSheet ? true : undefined,
      });

      return jsonResponse({ success: true, pledge: updated });
    }

    // 5. DELETE /api/pledge/:id (strict server-side ownership or admin session verification)
    const pledgeDeleteMatch = pathname.match(/^\/api\/pledge\/([^/]+)$/);
    if (method === 'DELETE' && pledgeDeleteMatch) {
      const id = decodeURIComponent(pledgeDeleteMatch[1]);
      const existing = repo.getPledgeRowById(id);
      if (!existing) {
        return jsonResponse({ error: 'Impegno non trovato.' }, 404);
      }

      const isAdmin = await isAdminSessionValid();
      const callerToken = extractPledgeOwnerToken(request, undefined, url);
      const authorized = await repo.verifyPledgeOwnership(existing, callerToken, isAdmin);
      if (!authorized) {
        return jsonResponse(
          { error: 'Non autorizzato a cancellare questo contributo.' },
          403
        );
      }

      repo.deletePledgeRow(id);
      return jsonResponse({ success: true, message: 'Contributo rimosso con successo.' });
    }

    // =========================================================================
    // BILATERAL GOOGLE SHEETS SYNC ENDPOINTS
    // =========================================================================

    // Inspect spreadsheet (admin-protected + requires Google OAuth Bearer token)
    if (method === 'POST' && pathname === '/api/sheets/inspect') {
      if (!(await isAdminSessionValid())) {
        return jsonResponse(
          { error: 'Accesso amministratore richiesto per configurare il Google Sheet.' },
          401
        );
      }

      const token = extractBearerToken(request);
      if (!token) {
        return jsonResponse({ error: 'Accedi prima con Google per collegare il foglio.' }, 401);
      }

      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: 'Corpo JSON non valido.' }, 400);

      const spreadsheetId = extractSpreadsheetId(String(body.spreadsheetUrlOrId || ''));
      if (!spreadsheetId) {
        return jsonResponse(
          { error: 'Link o ID Google Sheet non valido. Incolla l’URL completo del foglio Google.' },
          400
        );
      }

      const { title, tabs } = await fetchSpreadsheetMetadata(spreadsheetId, token, fetchImpl);
      if (tabs.length === 0) {
        return jsonResponse({ error: 'Nessun foglio trovato in questo documento.' }, 400);
      }

      const detected = detectDistributionTabs(tabs);
      return jsonResponse({
        success: true,
        spreadsheetId,
        spreadsheetTitle: title,
        tabs,
        suggestedWednesdayTab: detected.wednesdayTabName || tabs[0],
        suggestedFridayTab: detected.fridayTabName || tabs[0],
      });
    }

    // Save / disconnect Google Sheet configuration (strictly admin-protected!)
    if (method === 'POST' && pathname === '/api/sheets/config') {
      if (!(await isAdminSessionValid())) {
        return jsonResponse(
          { error: 'Accesso amministratore richiesto per modificare la configurazione Google Sheet.' },
          401
        );
      }

      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: 'Corpo JSON non valido.' }, 400);

      const result = repo.updateSheetSyncConfig({
        disconnect: Boolean(body.disconnect),
        spreadsheetId: body.spreadsheetId,
        spreadsheetTitle: body.spreadsheetTitle,
        wednesdayTabName: body.wednesdayTabName,
        fridayTabName: body.fridayTabName,
        autoSyncEnabled: body.autoSyncEnabled,
      });

      if (result.ok === false) {
        return jsonResponse({ error: result.error }, 400);
      }
      return jsonResponse({ success: true, state: result.state });
    }

    // Pull live data from Google Sheet -> SQLite (OAuth primary + link-shared CSV fallback)
    if (method === 'POST' && pathname === '/api/sheets/pull') {
      const body = (await readJsonBody(request)) || {};
      const silent = Boolean(body.silent);
      const force = Boolean(body.force);

      try {
        const token = extractBearerToken(request);
        const cfg = repo.getSettings().sheetSync;
        const spreadsheetId = extractSpreadsheetId(cfg?.spreadsheetId || '');
        if (!spreadsheetId) {
          if (silent) return jsonResponse({ success: false, state: repo.getPublicState() });
          return jsonResponse({ error: 'Nessun Google Sheet configurato.' }, 400);
        }

        // Respect Workers Free quotas on silent background polls when recently synced
        const now = Date.now();
        if (silent && !force && !token && now - repo.getLastPublicPullAt() < publicPullThrottleMs) {
          return jsonResponse({
            success: true,
            mode: 'cached',
            state: repo.getPublicState(),
          });
        }

        const requestedDay = body.distributionId as DistributionDay | undefined;
        const daysToSync: DistributionDay[] =
          requestedDay === 'wednesday' || requestedDay === 'friday'
            ? [requestedDay]
            : ['wednesday', 'friday'];

        let totalSynced = 0;
        let syncMode: 'oauth' | 'public' = token ? 'oauth' : 'public';
        let pulledAnyTab = false;
        let tokenExpired = false;

        await options.runSerialized(async () => {
          for (const day of daysToSync) {
            const tabName = day === 'wednesday' ? cfg?.wednesdayTabName : cfg?.fridayTabName;
            if (!tabName) continue;

            let grid: string[][] | null = null;
            if (token && !tokenExpired) {
              try {
                grid = await fetchSheetTabGrid(spreadsheetId, tabName, token, fetchImpl);
                syncMode = 'oauth';
              } catch (err: any) {
                if (err instanceof GoogleSheetsApiError && err.status === 401) {
                  tokenExpired = true;
                  grid = await fetchPublicSheetTabGrid(spreadsheetId, tabName, fetchImpl);
                  if (grid) syncMode = 'public';
                } else {
                  throw err;
                }
              }
            } else {
              grid = await fetchPublicSheetTabGrid(spreadsheetId, tabName, fetchImpl);
              syncMode = 'public';
            }

            if (grid) {
              const res = repo.applyParsedSheet(day, grid, tabName);
              totalSynced += res.pledgeCount;
              pulledAnyTab = true;
            }
          }
        });

        if (!pulledAnyTab) {
          if (silent) {
            return jsonResponse({
              success: false,
              requiresAuth: true,
              tokenExpired,
              state: repo.getPublicState(),
            });
          }
          return jsonResponse(
            {
              error: tokenExpired
                ? 'Sessione Google scaduta. Riconnetti il tuo account Google per leggere questo foglio privato.'
                : 'Questo foglio è privato: accedi con Google per leggerlo e sincronizzarlo.',
            },
            401
          );
        }

        repo.setLastPublicPullAt(Date.now());
        return jsonResponse({
          success: true,
          mode: syncMode,
          tokenExpired,
          syncedPledges: totalSynced,
          state: repo.getPublicState(),
        });
      } catch (err: any) {
        if (silent) return jsonResponse({ success: false, state: repo.getPublicState() });
        const status = err instanceof GoogleSheetsApiError ? err.status : 500;
        return jsonResponse(
          { error: err?.message || 'Errore durante la sincronizzazione dal Google Sheet.' },
          status
        );
      }
    }

    // Push new pledge from Webapp -> Google Sheet + SQLite (serialized to avoid row collisions)
    if (method === 'POST' && pathname === '/api/sheets/push-pledge') {
      const token = extractBearerToken(request);
      if (!token) {
        return jsonResponse(
          { error: 'Sessione Google richiesta per aggiornare il foglio.' },
          401
        );
      }

      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: 'Corpo JSON non valido.' }, 400);

      const { distributionId, volunteerName, isAnonymous, items, notes, userToken, volunteerId } = body;
      if (
        (distributionId !== 'wednesday' && distributionId !== 'friday') ||
        typeof volunteerName !== 'string' ||
        !volunteerName.trim()
      ) {
        return jsonResponse({ error: 'Dati incompleti per il salvataggio.' }, 400);
      }

      const validItems = normalizePledgeItems(items);
      if (validItems.length === 0) {
        return jsonResponse(
          { error: 'Inserisci almeno un prodotto con quantità valida.' },
          400
        );
      }

      const cfg = repo.getSettings().sheetSync;
      const spreadsheetId = extractSpreadsheetId(cfg?.spreadsheetId || '');
      const tabName = repo.getConfiguredTabForDay(distributionId);
      if (!spreadsheetId || !tabName) {
        return jsonResponse(
          { error: 'Foglio Google non configurato per questa distribuzione.' },
          400
        );
      }

      const result = await options.runSerialized(async () => {
        const latestGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token, fetchImpl);
        const { updates, assignedRefs } = buildSheetAppendUpdates(
          latestGrid,
          tabName,
          volunteerName.trim(),
          Boolean(isAnonymous),
          validItems,
          repo.getProducts()
        );

        await batchUpdateSheetCells(spreadsheetId, updates, token, fetchImpl);

        const created = await repo.createPledge({
          distributionId,
          volunteerId: typeof volunteerId === 'string' ? volunteerId : undefined,
          volunteerName: volunteerName.trim().slice(0, 100),
          isAnonymous: Boolean(isAnonymous),
          notes: typeof notes === 'string' ? notes.trim().slice(0, 300) : '',
          items: validItems,
          source: 'webapp',
          pendingSheetSync: false,
          sheetRowRefs: assignedRefs,
          providedOwnerToken: typeof userToken === 'string' ? userToken : undefined,
        });

        const refreshedGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token, fetchImpl);
        repo.applyParsedSheet(distributionId, refreshedGrid, tabName);

        // Locate the synced pledge ID corresponding to our written row refs so the client can map ownership cleanly
        const freshState = repo.getPublicState();
        const syncedPledge =
          freshState.pledges.find(
            (p) =>
              p.distributionId === distributionId &&
              p.sheetRowRefs?.some((r) =>
                assignedRefs.some((ar) => ar.range.toUpperCase() === r.range.toUpperCase())
              )
          ) || created.pledge;

        return {
          pledge: syncedPledge,
          ownerToken: created.ownerToken,
          writtenCells: assignedRefs.length,
          state: freshState,
        };
      });

      return jsonResponse({
        success: true,
        pledge: result.pledge,
        ownerToken: result.ownerToken,
        writtenCells: result.writtenCells,
        state: result.state,
      });
    }

    // Update pledge bilaterally in Google Sheet + SQLite
    const sheetUpdateMatch = pathname.match(/^\/api\/sheets\/update-pledge\/([^/]+)$/);
    if (method === 'PUT' && sheetUpdateMatch) {
      const token = extractBearerToken(request);
      if (!token) {
        return jsonResponse(
          { error: 'Sessione Google richiesta per aggiornare il foglio.' },
          401
        );
      }

      const id = decodeURIComponent(sheetUpdateMatch[1]);
      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: 'Corpo JSON non valido.' }, 400);

      const isAdmin = await isAdminSessionValid();
      const callerToken = extractPledgeOwnerToken(request, body.userToken, url);

      const result = await options.runSerialized(async () => {
        const existing = repo.getPledgeRowById(id);
        if (!existing) {
          throw new GoogleSheetsApiError(404, 'Impegno non trovato.');
        }

        const authorized = await repo.verifyPledgeOwnership(existing, callerToken, isAdmin);
        if (!authorized) {
          throw new GoogleSheetsApiError(403, 'Non autorizzato a modificare questo contributo.');
        }

        const distDay: DistributionDay =
          existing.distribution_id === 'wednesday' ? 'wednesday' : 'friday';
        const cfg = repo.getSettings().sheetSync;
        const spreadsheetId = extractSpreadsheetId(cfg?.spreadsheetId || '');
        const tabName = repo.getConfiguredTabForDay(distDay);
        if (!spreadsheetId || !tabName) {
          throw new GoogleSheetsApiError(
            400,
            'Foglio Google non configurato per questa distribuzione.'
          );
        }

        let existingRefs: SheetCellRef[] = [];
        try {
          existingRefs = existing.sheet_row_refs_json
            ? (JSON.parse(existing.sheet_row_refs_json) as SheetCellRef[])
            : [];
        } catch {
          existingRefs = [];
        }

        if (existingRefs.length > 0) {
          const clearUpdates = buildSheetClearUpdates(tabName, existingRefs);
          await batchUpdateSheetCells(spreadsheetId, clearUpdates, token, fetchImpl);
        }

        const nextIsAnon =
          typeof body.isAnonymous === 'boolean' ? body.isAnonymous : Boolean(existing.is_anonymous);
        const nextName =
          typeof body.volunteerName === 'string' && body.volunteerName.trim()
            ? body.volunteerName.trim()
            : existing.volunteer_name;
        const nextItems =
          body.items !== undefined
            ? normalizePledgeItems(body.items)
            : (JSON.parse(existing.items_json) as PledgeItem[]);

        if (nextItems.length === 0) {
          throw new GoogleSheetsApiError(400, 'Inserisci almeno un prodotto con quantità valida.');
        }

        const latestGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token, fetchImpl);
        const { updates, assignedRefs } = buildSheetAppendUpdates(
          latestGrid,
          tabName,
          nextName,
          nextIsAnon,
          nextItems,
          repo.getProducts()
        );
        await batchUpdateSheetCells(spreadsheetId, updates, token, fetchImpl);

        const updatedPledge = repo.updatePledgeRow(id, {
          volunteerName: nextName,
          isAnonymous: nextIsAnon,
          notes: typeof body.notes === 'string' ? body.notes : undefined,
          items: nextItems,
          sheetRowRefs: assignedRefs,
          pendingSheetSync: false,
        });

        const refreshedGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token, fetchImpl);
        repo.applyParsedSheet(distDay, refreshedGrid, tabName);

        return { pledge: updatedPledge, state: repo.getPublicState() };
      });

      return jsonResponse({ success: true, pledge: result.pledge, state: result.state });
    }

    // Delete pledge bilaterally from Google Sheet + SQLite
    const sheetDeleteMatch = pathname.match(/^\/api\/sheets\/delete-pledge\/([^/]+)$/);
    if (method === 'DELETE' && sheetDeleteMatch) {
      const token = extractBearerToken(request);
      if (!token) {
        return jsonResponse(
          { error: 'Sessione Google richiesta per rimuovere dal foglio.' },
          401
        );
      }

      const id = decodeURIComponent(sheetDeleteMatch[1]);
      const isAdmin = await isAdminSessionValid();
      const callerToken = extractPledgeOwnerToken(request, undefined, url);

      await options.runSerialized(async () => {
        const existing = repo.getPledgeRowById(id);
        if (!existing) {
          throw new GoogleSheetsApiError(404, 'Impegno non trovato.');
        }

        const authorized = await repo.verifyPledgeOwnership(existing, callerToken, isAdmin);
        if (!authorized) {
          throw new GoogleSheetsApiError(403, 'Non autorizzato a cancellare questo contributo.');
        }

        const distDay: DistributionDay =
          existing.distribution_id === 'wednesday' ? 'wednesday' : 'friday';
        const cfg = repo.getSettings().sheetSync;
        const spreadsheetId = extractSpreadsheetId(cfg?.spreadsheetId || '');
        const tabName = repo.getConfiguredTabForDay(distDay);

        let existingRefs: SheetCellRef[] = [];
        try {
          existingRefs = existing.sheet_row_refs_json
            ? (JSON.parse(existing.sheet_row_refs_json) as SheetCellRef[])
            : [];
        } catch {
          existingRefs = [];
        }

        if (spreadsheetId && tabName && existingRefs.length > 0) {
          const clearUpdates = buildSheetClearUpdates(tabName, existingRefs);
          await batchUpdateSheetCells(spreadsheetId, clearUpdates, token, fetchImpl);
        }

        repo.deletePledgeRow(id);

        if (spreadsheetId && tabName) {
          const refreshedGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token, fetchImpl);
          repo.applyParsedSheet(distDay, refreshedGrid, tabName);
        }
      });

      return jsonResponse({ success: true, state: repo.getPublicState() });
    }

    // Push pending local pledges to Google Sheet
    if (method === 'POST' && pathname === '/api/sheets/push-pending') {
      const token = extractBearerToken(request);
      if (!token) {
        return jsonResponse(
          { error: 'Accedi con Google per inviare le adesioni al foglio.' },
          401
        );
      }

      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: 'Corpo JSON non valido.' }, 400);

      const distributionId = body.distributionId as DistributionDay;
      if (distributionId !== 'wednesday' && distributionId !== 'friday') {
        return jsonResponse({ error: 'Distribuzione non valida.' }, 400);
      }

      const cfg = repo.getSettings().sheetSync;
      const spreadsheetId = extractSpreadsheetId(cfg?.spreadsheetId || '');
      const tabName = repo.getConfiguredTabForDay(distributionId);
      if (!spreadsheetId || !tabName) {
        return jsonResponse(
          { error: 'Foglio Google non configurato per questa distribuzione.' },
          400
        );
      }

      const pushedCount = await options.runSerialized(async () => {
        const pendingRows = repo.getPendingPledgesForDay(distributionId);
        if (pendingRows.length === 0) return 0;

        const workingGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token, fetchImpl);
        const allUpdates: SheetValueUpdate[] = [];
        const products = repo.getProducts();

        for (const row of pendingRows) {
          const items = JSON.parse(row.items_json) as PledgeItem[];
          const { updates, assignedRefs } = buildSheetAppendUpdates(
            workingGrid,
            tabName,
            row.volunteer_name,
            Boolean(row.is_anonymous),
            items,
            products
          );
          applyUpdatesToLocalGrid(workingGrid, assignedRefs, updates);
          allUpdates.push(...updates);
          repo.markPledgeSynced(row.id, assignedRefs);
        }

        await batchUpdateSheetCells(spreadsheetId, allUpdates, token, fetchImpl);

        const refreshedGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token, fetchImpl);
        repo.applyParsedSheet(distributionId, refreshedGrid, tabName);

        return pendingRows.length;
      });

      return jsonResponse({
        success: true,
        pushedCount,
        state: repo.getPublicState(),
      });
    }

    // =========================================================================
    // ADMIN AUTHENTICATION & MANAGEMENT ENDPOINTS
    // =========================================================================

    if (method === 'GET' && pathname === '/api/admin/status') {
      const mode = repo.getAdminAuthMode(options.adminPassword);
      const authenticated = await isAdminSessionValid();
      return jsonResponse({
        configured: mode.configured,
        envConfigured: mode.envConfigured,
        setupRequired: mode.setupRequired,
        authenticated,
      });
    }

    if (method === 'POST' && pathname === '/api/admin/setup') {
      const body = await readJsonBody(request);
      if (!body || typeof body.password !== 'string') {
        return jsonResponse({ error: 'Specifica una password valida (minimo 8 caratteri).' }, 400);
      }
      try {
        const claimed = await repo.claimInitialAdminPassword(body.password, options.adminPassword);
        if (claimed.ok === false) {
          return jsonResponse({ error: claimed.error }, claimed.status);
        }
        const session = await repo.createAdminSession();
        return jsonResponse({
          success: true,
          token: session.token,
          expiresAt: session.expiresAt,
        });
      } catch (err: any) {
        if (err?.message === 'ALREADY_CLAIMED') {
          return jsonResponse({ error: 'La password amministratore è già stata configurata.' }, 403);
        }
        throw err;
      }
    }

    if (method === 'POST' && pathname === '/api/admin/login') {
      const body = await readJsonBody(request);
      if (!body || typeof body.password !== 'string') {
        return jsonResponse({ error: 'Inserisci la password amministratore.' }, 400);
      }

      const mode = repo.getAdminAuthMode(options.adminPassword);
      if (!mode.configured) {
        return jsonResponse(
          {
            error: 'Password amministratore non ancora configurata. Completa prima la configurazione iniziale.',
            setupRequired: true,
          },
          403
        );
      }

      const valid = await repo.verifyAdminCredentials(body.password, options.adminPassword);
      if (!valid) {
        return jsonResponse({ error: 'Password non corretta.' }, 401);
      }

      const session = await repo.createAdminSession();
      return jsonResponse({
        success: true,
        token: session.token,
        expiresAt: session.expiresAt,
      });
    }

    if (method === 'POST' && pathname === '/api/admin/logout') {
      const adminToken = extractAdminToken(request);
      await repo.revokeAdminSession(adminToken);
      return jsonResponse({ success: true });
    }

    // All routes below require a valid opaque server-side admin session
    if (pathname.startsWith('/api/admin/')) {
      if (!(await isAdminSessionValid())) {
        return jsonResponse({ error: 'Accesso riservato agli amministratori.' }, 401);
      }

      if (method === 'GET' && pathname === '/api/admin/data') {
        return jsonResponse(repo.getAdminData());
      }

      if (method === 'POST' && pathname === '/api/admin/volunteers') {
        const body = await readJsonBody(request);
        if (!body || typeof body.firstName !== 'string' || !body.firstName.trim()) {
          return jsonResponse({ error: 'Il nome è obbligatorio.' }, 400);
        }
        const volunteersRegistry = repo.upsertVolunteer({
          id: typeof body.id === 'string' ? body.id : undefined,
          firstName: body.firstName,
          lastName: typeof body.lastName === 'string' ? body.lastName : '',
          phone: typeof body.phone === 'string' ? body.phone : '',
          notes: typeof body.notes === 'string' ? body.notes : '',
        });
        return jsonResponse({ success: true, volunteersRegistry });
      }

      if (method === 'POST' && pathname === '/api/admin/volunteers/import') {
        const body = await readJsonBody(request);
        if (!body || typeof body.csvContent !== 'string') {
          return jsonResponse({ error: 'Contenuto non valido.' }, 400);
        }
        const res = repo.importVolunteersCsv(body.csvContent);
        return jsonResponse({ success: true, ...res });
      }

      const volDeleteMatch = pathname.match(/^\/api\/admin\/volunteers\/([^/]+)$/);
      if (method === 'DELETE' && volDeleteMatch) {
        const id = decodeURIComponent(volDeleteMatch[1]);
        const volunteersRegistry = repo.deleteVolunteer(id);
        return jsonResponse({ success: true, volunteersRegistry });
      }

      if (method === 'POST' && pathname === '/api/admin/catalog') {
        const body = await readJsonBody(request);
        if (!body || !Array.isArray(body.products)) {
          return jsonResponse({ error: 'Formato prodotti non valido.' }, 400);
        }
        const products = repo.replaceCatalog(body.products);
        return jsonResponse({ success: true, products });
      }

      if (method === 'POST' && pathname === '/api/admin/reset-distribution') {
        const body = (await readJsonBody(request)) || {};
        const distId =
          body.distributionId === 'wednesday' || body.distributionId === 'friday'
            ? (body.distributionId as DistributionDay)
            : undefined;
        const pledges = repo.resetDistribution(distId);
        return jsonResponse({ success: true, pledges });
      }

      if (method === 'POST' && pathname === '/api/admin/settings') {
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ error: 'Corpo JSON non valido.' }, 400);
        const result = repo.updateSettingsAndDistributions(body.settings, body.distributions);
        return jsonResponse({ success: true, ...result });
      }

      if (method === 'POST' && pathname === '/api/admin/import-snapshot') {
        const body = await readJsonBody(request);
        if (!body || typeof body !== 'object') {
          return jsonResponse({ error: 'Snapshot JSON non valido.' }, 400);
        }
        const stats = await repo.importSnapshot(body);
        return jsonResponse({
          success: true,
          ...stats,
          state: repo.getPublicState(),
        });
      }
    }

    // Strict JSON 404 for any unmatched /api/* route (never HTML)
    return jsonResponse({ error: 'Endpoint API non trovato.' }, 404);
  } catch (err: any) {
    if (err instanceof GoogleSheetsApiError) {
      return jsonResponse({ error: err.message }, err.status);
    }
    return jsonResponse(
      { error: err?.message || 'Errore interno del server.' },
      500
    );
  }
}

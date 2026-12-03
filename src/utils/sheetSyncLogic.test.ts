import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  parseCsvToGrid,
  parseTeamSadaqaSheet,
  buildSheetAppendUpdates,
  buildSheetClearUpdates,
  extractSpreadsheetId,
  detectDistributionTabs,
  sanitizeSheetText,
} from './sheetSyncLogic.ts';

const sampleCsvPath = path.resolve(
  process.cwd(),
  'public/assets/aistudio/Distribuzione_Venerd___37992f1b'
);

test('extractSpreadsheetId parses full Google Sheets URLs and rejects invalid inputs', () => {
  assert.equal(
    extractSpreadsheetId(
      'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'
    ),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(
    extractSpreadsheetId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(extractSpreadsheetId('http://127.0.0.1:8080/evil'), null);
  assert.equal(extractSpreadsheetId('../etc/passwd'), null);
});

test('parseTeamSadaqaSheet parses the real attached Distribuzione Venerdi sheet accurately', () => {
  const csv = fs.readFileSync(sampleCsvPath, 'utf-8');
  const grid = parseCsvToGrid(csv);
  const parsed = parseTeamSadaqaSheet(grid, 'friday');

  // Verify header metadata
  assert.equal(parsed.headerMeta?.timeMeeting, '19:00');
  assert.equal(parsed.headerMeta?.timeDeparture, '19:30');
  assert.equal(parsed.headerMeta?.locationMeeting, 'Viale Brianza 36');

  // Verify essential products & targets
  const bread = parsed.products.find((p) => p.id === 'bread');
  const meat = parsed.products.find((p) => p.id === 'meat');
  const cheese = parsed.products.find((p) => p.id === 'cheese');
  assert.equal(bread?.targetQuantity, 40);
  assert.equal(meat?.targetQuantity, 4);
  assert.equal(cheese?.targetQuantity, 6);

  // Verify Succo Brik target reconstructed as remaining (34) + promised (6) = 40
  const succoBrik = parsed.products.find((p) => p.name.toLowerCase().includes('succo brik'));
  assert.ok(succoBrik);
  assert.equal(succoBrik.targetQuantity, 40);
  assert.ok(succoBrik.sheetName?.includes('🧃'));

  // Verify Merendine Halal parsed with target 40 and exact sheetName
  const merendine = parsed.products.find((p) => p.name.toLowerCase().includes('merendine'));
  assert.ok(merendine);
  assert.equal(merendine.targetQuantity, 40);
  assert.ok(merendine.sheetName?.includes('🥐'));

  // Verify Khaled M. grouped across Pane (40), Affettati Halal (4), Formaggio (2)
  const khaled = parsed.pledges.find((p) => p.volunteerName.startsWith('Khaled'));
  assert.ok(khaled);
  assert.equal(khaled.items.find((i) => i.productId === 'bread')?.quantity, 40);
  assert.equal(khaled.items.find((i) => i.productId === 'meat')?.quantity, 4);
  assert.equal(khaled.items.find((i) => i.productId === 'cheese')?.quantity, 2);

  // Verify Hesham I. bringing 6 Succo Brik
  const hesham = parsed.pledges.find((p) => p.volunteerName.startsWith('Hesham'));
  assert.ok(hesham);
  assert.equal(hesham.items[0]?.quantity, 6);
  assert.equal(hesham.items[0]?.productId, succoBrik.id);

  // Verify Abdalla R. grouped across Formaggio (4) and Acqua
  const abdalla = parsed.pledges.find((p) => p.volunteerName.startsWith('Abdalla'));
  assert.ok(abdalla);
  assert.equal(abdalla.items.find((i) => i.productId === 'cheese')?.quantity, 4);
  assert.ok(abdalla.items.some((i) => i.productName.toLowerCase().includes('acqua')));

  // Verify ahmed & Ali.K are preserved as participants
  assert.ok(parsed.pledges.some((p) => p.volunteerName.toLowerCase() === 'ahmed'));
  assert.ok(parsed.pledges.some((p) => p.volunteerName.toLowerCase().includes('ali')));
});

test('buildSheetAppendUpdates writes Pane, Merendine Halal, and Custom product to exact free cells without touching formulas', () => {
  const csv = fs.readFileSync(sampleCsvPath, 'utf-8');
  const grid = parseCsvToGrid(csv);
  const parsed = parseTeamSadaqaSheet(grid, 'friday');
  const merendine = parsed.products.find((p) => p.name.toLowerCase().includes('merendine'))!;

  const { updates, assignedRefs } = buildSheetAppendUpdates(
    grid,
    'Distribuzione Venerdì',
    'Marco R.',
    false,
    [
      { productId: 'bread', productName: 'Pane (senza alcol)', quantity: 40, unit: 'pz' },
      { productId: merendine.id, productName: merendine.name, quantity: 40, unit: 'pz' },
      { productId: 'custom-datteri', productName: 'Datteri', quantity: 3, unit: 'conf', isCustom: true },
    ],
    parsed.products
  );

  assert.equal(updates.length, 3);
  assert.equal(assignedRefs.length, 3);

  // Pane row 5 is occupied by Khaled M., so Marco R. must go into row 6 (B6:C6)
  assert.equal(updates[0].range, "'Distribuzione Venerdì'!B6:C6");
  assert.deepEqual(updates[0].values, [['Marco R.', 40]]);

  // Resto della spesa rows 26..29 are occupied (Hesham, ahmed, Abdalla, Ali.K), so Merendine Halal goes into B30:E30
  assert.equal(updates[1].range, "'Distribuzione Venerdì'!B30:E30");
  assert.equal(updates[1].values[0][0], 'Marco R.');
  assert.equal(updates[1].values[0][1], merendine.sheetName); // exact emoji label for SUMIF!
  assert.equal(updates[1].values[0][2], 40);
  assert.equal(updates[1].values[0][3], '');

  // Custom item goes into next free row B31:E31 with product in column E
  assert.equal(updates[2].range, "'Distribuzione Venerdì'!B31:E31");
  assert.deepEqual(updates[2].values, [['Marco R.', '', 3, 'Datteri']]);

  // Clear updates generate exact empty cells
  const clears = buildSheetClearUpdates('Distribuzione Venerdì', assignedRefs);
  assert.equal(clears[0].range, "'Distribuzione Venerdì'!B6:C6");
  assert.deepEqual(clears[0].values, [['', '']]);
  assert.equal(clears[1].range, "'Distribuzione Venerdì'!B30:E30");
  assert.deepEqual(clears[1].values, [['', '', '', '']]);
});

test('sanitizeSheetText neutralizes formula injection prefixes', () => {
  assert.equal(sanitizeSheetText('=CMD()'), "'=CMD()");
  assert.equal(sanitizeSheetText('+123'), "'+123");
  assert.equal(sanitizeSheetText('Zakariya K.'), 'Zakariya K.');
});

test('detectDistributionTabs identifies Mercoledi and Venerdi tabs automatically', () => {
  const tabs = detectDistributionTabs(['Anagrafica', 'Distribuzione Mercoledì', 'Distribuzione Venerdì']);
  assert.equal(tabs.wednesdayTabName, 'Distribuzione Mercoledì');
  assert.equal(tabs.fridayTabName, 'Distribuzione Venerdì');
});

test('full bilateral round-trip: Webapp -> Sheet -> Webapp and Delete -> Sheet -> Webapp', async () => {
  const { calculateProductSummaries } = await import('./distributionLogic.ts');
  const csv = fs.readFileSync(sampleCsvPath, 'utf-8');
  const grid = parseCsvToGrid(csv);
  const initialParsed = parseTeamSadaqaSheet(grid, 'friday');
  const merendine = initialParsed.products.find((p) => p.name.toLowerCase().includes('merendine'))!;

  // 1. Verify presence-only volunteers (ahmed, Ali.K) do NOT pollute food summaries
  const initialSummaries = calculateProductSummaries(initialParsed.products, initialParsed.pledges, 'friday');
  assert.equal(
    initialSummaries.some((s) => s.product.name.toLowerCase().includes('presenza')),
    false
  );

  // 2. Write a new pledge from Webapp (40 Pane + 40 Merendine Halal + 10 Datteri) onto the Sheet grid
  const { updates, assignedRefs } = buildSheetAppendUpdates(
    grid,
    'Distribuzione Venerdì',
    'Sara T.',
    false,
    [
      { productId: 'bread', productName: 'Pane (senza alcol)', quantity: 40, unit: 'pz' },
      { productId: merendine.id, productName: merendine.name, quantity: 40, unit: 'pz' },
      { productId: 'custom-datteri', productName: 'Datteri', quantity: 10, unit: 'conf', isCustom: true },
    ],
    initialParsed.products
  );

  // Helper to apply Google Sheets A1 batch updates onto our in-memory grid
  const applyBatchToGrid = (targetGrid: string[][], batch: { range: string; values: (string | number)[][] }[]) => {
    for (const u of batch) {
      const m = u.range.match(/!([A-Z]+)(\d+):/);
      assert.ok(m, `Invalid A1 range: ${u.range}`);
      const colStart = m[1].charCodeAt(0) - 65;
      const rowIdx = parseInt(m[2], 10) - 1;
      while (targetGrid.length <= rowIdx) targetGrid.push([]);
      for (let c = 0; c < u.values[0].length; c++) {
        while (targetGrid[rowIdx].length <= colStart + c) targetGrid[rowIdx].push('');
        targetGrid[rowIdx][colStart + c] = String(u.values[0][c]);
      }
    }
  };

  applyBatchToGrid(grid, updates);
  // Simulate Google Sheet SUMIF recalculating Column H remaining for Merendine Halal (40 - 40 = 0)
  for (let r = 25; r < grid.length; r++) {
    if ((grid[r]?.[6] || '').toLowerCase().includes('merendine')) {
      grid[r][7] = '0';
    }
  }

  // 3. Re-parse Sheet -> Webapp and verify bilateral consistency
  const afterPush = parseTeamSadaqaSheet(grid, 'friday', initialParsed.products);
  const sara = afterPush.pledges.find((p) => p.volunteerName === 'Sara T.');
  assert.ok(sara, 'Sara T. should appear in webapp after writing to Sheet');
  assert.equal(sara.items.find((i) => i.productId === 'bread')?.quantity, 40);
  assert.equal(sara.items.find((i) => i.productId === merendine.id)?.quantity, 40);
  assert.equal(sara.items.find((i) => i.productName === 'Datteri')?.quantity, 10);

  const afterSummaries = calculateProductSummaries(afterPush.products, afterPush.pledges, 'friday');
  const merendineSummary = afterSummaries.find((s) => s.product.id === merendine.id)!;
  assert.equal(merendineSummary.totalPromised, 40);
  assert.equal(merendineSummary.remaining, 0);
  assert.equal(merendineSummary.isCompleted, true);

  // 4. Delete Sara T.'s pledge via buildSheetClearUpdates and verify clean removal while Khaled M. stays intact
  const clears = buildSheetClearUpdates('Distribuzione Venerdì', assignedRefs);
  applyBatchToGrid(grid, clears);
  const afterDelete = parseTeamSadaqaSheet(grid, 'friday', initialParsed.products);
  assert.equal(
    afterDelete.pledges.some((p) => p.volunteerName === 'Sara T.'),
    false
  );
  assert.ok(afterDelete.pledges.some((p) => p.volunteerName.startsWith('Khaled')));
});

test('two separate anonymous volunteers on Sheet stay distinct and custom Succo variants do not collide', async () => {
  const { matchCatalogProduct } = await import('./sheetSyncLogic.ts');
  const csv = fs.readFileSync(sampleCsvPath, 'utf-8');
  const grid = parseCsvToGrid(csv);
  const parsed = parseTeamSadaqaSheet(grid, 'friday');

  // Ensure "Succo d'arancia" does NOT falsely match "Succo"
  assert.equal(matchCatalogProduct("Succo d'arancia", parsed.products), undefined);
  assert.ok(matchCatalogProduct('Succo', parsed.products));
  assert.ok(matchCatalogProduct('Frutta Morbida (es. banane)', parsed.products));

  // Add two separate anonymous rows to the Sheet
  while (grid.length <= 32) grid.push([]);
  grid[30] = ['', 'Volontario anonimo', 'Acqua 🍶', '12', ''];
  grid[31] = ['', 'Anonimo', 'Merendine Halal 🥐 ', '20', ''];

  const withAnons = parseTeamSadaqaSheet(grid, 'friday', parsed.products);
  const anonPledges = withAnons.pledges.filter((p) => p.isAnonymous);
  assert.equal(anonPledges.length, 2, 'Distinct anonymous rows must stay separate pledges');
  assert.equal(anonPledges[0].sheetRowRefs?.length, 1);
  assert.equal(anonPledges[1].sheetRowRefs?.length, 1);
});

test('real-time product association: Column E catalog/essential match, dual C+E rows, and unnamed rows update product totals', async () => {
  const { calculateProductSummaries } = await import('./distributionLogic.ts');
  const csv = fs.readFileSync(sampleCsvPath, 'utf-8');
  const grid = parseCsvToGrid(csv);
  const baseParsed = parseTeamSadaqaSheet(grid, 'friday');
  const merendine = baseParsed.products.find((p) => p.name.toLowerCase().includes('merendine'))!;
  const acqua = baseParsed.products.find((p) => p.name.toLowerCase().includes('acqua'))!;
  const succoBrik = baseParsed.products.find((p) => p.name.toLowerCase().includes('succo brik'))!;

  const setRestCells = (rowIdx0: number, name: string, prod: string, qty: string, custom: string) => {
    while (grid.length <= rowIdx0) grid.push([]);
    while (grid[rowIdx0].length < 5) grid[rowIdx0].push('');
    grid[rowIdx0][1] = name;
    grid[rowIdx0][2] = prod;
    grid[rowIdx0][3] = qty;
    grid[rowIdx0][4] = custom;
  };

  // 1) Unnamed volunteer adds 15 to Pane in row 6 (B6 empty, C6 = 15)
  grid[5][1] = '';
  grid[5][2] = '15';

  // 2) Volunteer types "Merendine Halal" into Column E (PRODOTTO NON IN LISTA) instead of dropdown C -> must map to real Merendine product, NOT duplicate custom!
  setRestCells(30, 'Youssef H.', '', '12', 'Merendine Halal');

  // 3) Volunteer writes "Panini" in Column E -> must associate to 'bread' essential!
  setRestCells(31, 'Nour E.', '', '10', 'Panini');

  // 4) Volunteer fills BOTH Column C (Acqua) AND Column E (Datteri) -> both must be recorded!
  setRestCells(32, 'Bilal D.', 'Acqua 🍶', '8', 'Datteri');

  // 5) Unnamed volunteer picks Succo Brik in Column C + qty 10 (B empty) -> must update Succo Brik total!
  setRestCells(33, '', 'Succo Brik 🧃', '10', '');
  // Simulate Sheet SUMIF recalculating Column H remaining for Succo Brik (was 34, minus 10 -> 24)
  for (let r = 25; r < grid.length; r++) {
    if ((grid[r]?.[6] || '').toLowerCase().includes('succo brik')) {
      grid[r][7] = '24';
    }
  }

  const parsed = parseTeamSadaqaSheet(grid, 'friday', baseParsed.products);
  const summaries = calculateProductSummaries(parsed.products, parsed.pledges, 'friday');

  // Pane: Khaled (40) + Unnamed row 6 (15) + Nour "Panini" in Col E (10) = 65
  const breadSum = summaries.find((s) => s.product.id === 'bread')!;
  assert.equal(breadSum.totalPromised, 65);

  // Merendine Halal: Youssef (12 via Col E), target MUST stay 40 (not inflated to 52!), and no duplicate custom Merendine!
  const merendineSum = summaries.find((s) => s.product.id === merendine.id)!;
  assert.equal(merendineSum.totalPromised, 12);
  assert.equal(merendineSum.product.targetQuantity, 40);
  assert.equal(
    summaries.filter((s) => s.product.name.toLowerCase().includes('merendine')).length,
    1
  );

  // Bilal D. has BOTH Acqua (catalog) and Datteri (custom)
  const bilal = parsed.pledges.find((p) => p.volunteerName === 'Bilal D.')!;
  assert.ok(bilal);
  assert.equal(bilal.items.length, 2);
  assert.ok(bilal.items.some((i) => i.productId === acqua.id && i.quantity === 8 && !i.isCustom));
  assert.ok(bilal.items.some((i) => i.productName === 'Datteri' && i.quantity === 8 && i.isCustom));

  // Succo Brik: Hesham (6) + Unnamed row 34 (10) = 16, target stays 24 + 16 = 40
  const succoSum = summaries.find((s) => s.product.id === succoBrik.id)!;
  assert.equal(succoSum.totalPromised, 16);
  assert.equal(succoSum.product.targetQuantity, 40);
});



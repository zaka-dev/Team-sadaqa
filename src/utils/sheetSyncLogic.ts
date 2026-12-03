import type {
  DistributionDay,
  Pledge,
  PledgeItem,
  ProductItem,
  SheetCellRef,
} from '../types/index.ts';
import { normalizeSearch } from './distributionLogic.ts';

export interface SheetAnchors {
  essentialsHeaderRow: number; // 1-indexed row containing "Pane ... | Affettati ... | Formaggio ..."
  essentialsDataStartRow: number; // 1-indexed first volunteer row for essentials (usually row 5)
  essentialsDataEndRow: number; // 1-indexed last volunteer row before reminder row (usually row 21)
  breadNameCol: number; // 0-indexed (default 1 = B)
  breadQtyCol: number; // 0-indexed (default 2 = C)
  meatNameCol: number; // 0-indexed (default 4 = E)
  meatQtyCol: number; // 0-indexed (default 5 = F)
  cheeseNameCol: number; // 0-indexed (default 7 = H)
  cheeseQtyCol: number; // 0-indexed (default 8 = I)
  restHeaderRow: number; // 1-indexed row with "Nome | Prodotto | Quantità Raggiunta | PRODOTTO NON IN LISTA"
  restDataStartRow: number; // 1-indexed (usually row 26)
  restNameCol: number; // 0-indexed (default 1 = B)
  restProductCol: number; // 0-indexed (default 2 = C)
  restQtyCol: number; // 0-indexed (default 3 = D)
  restCustomCol: number; // 0-indexed (default 4 = E)
  catalogProductCol: number; // 0-indexed (default 6 = G)
  catalogRemainingCol: number; // 0-indexed (default 7 = H)
}

export interface ParsedSheetResult {
  anchors: SheetAnchors;
  products: ProductItem[];
  pledges: Pledge[];
  headerMeta?: {
    titleLine?: string;
    timeMeeting?: string;
    timeDeparture?: string;
    locationMeeting?: string;
  };
}

export interface SheetValueUpdate {
  range: string; // Full A1 range including quoted sheet tab name, e.g. "'Distribuzione Venerdì'!B6:C6"
  values: (string | number)[][];
}

/**
 * Validates and extracts a Google Spreadsheet ID from either a full URL or raw ID.
 * Rejects invalid characters to prevent path injection or SSRF.
 */
export function extractSpreadsheetId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  // Match full Google Sheets URL: https://docs.google.com/spreadsheets/d/<ID>/...
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{15,120})/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  // Match raw spreadsheet ID
  if (/^[a-zA-Z0-9-_]{15,120}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

/**
 * Quotes a Google Sheet tab name safely for A1 notation
 */
export function formatSheetRange(tabName: string, a1Range: string): string {
  const safeTab = tabName.replace(/'/g, "''");
  return `'${safeTab}'!${a1Range}`;
}

/**
 * Converts 0-indexed column number to A1 column letter (0 -> A, 1 -> B, ...)
 */
export function colIndexToLetter(col: number): string {
  let n = col;
  let letter = '';
  while (n >= 0) {
    letter = String.fromCharCode((n % 26) + 65) + letter;
    n = Math.floor(n / 26) - 1;
  }
  return letter;
}

/**
 * Strips emojis, parenthetical notes, and punctuation to robustly match product names
 * between the webapp catalog and the Google Sheet (e.g. "Merendine Halal 🥐 " <-> "Merendine Halal").
 */
export function normalizeProductKey(name: string): string {
  const stripped = (name || '')
    // Remove emoji & pictographs
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]/gu, ' ')
    // Remove parenthetical counts/descriptions like "(40/40)" or "(es. banane)"
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-zA-ZÀ-ÿ0-9\s]/g, ' ');
  return normalizeSearch(stripped).replace(/\s+/g, ' ').trim();
}

/**
 * Strips emojis and trailing whitespace for clean display in the webapp UI
 */
export function cleanSheetProductDisplayName(raw: string): string {
  const withoutEmoji = (raw || '')
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return withoutEmoji || (raw || '').trim();
}

/**
 * Prevents spreadsheet formula injection when writing user-provided strings
 */
export function sanitizeSheetText(value: string): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

/**
 * RFC-4180 compliant CSV parser (supports multiline quoted cells like B1 and D25 in Team Sadaqa sheet)
 */
export function parseCsvToGrid(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

function getCell(grid: string[][], row1: number, col0: number): string {
  const r = grid[row1 - 1];
  if (!r || col0 < 0 || col0 >= r.length) return '';
  return String(r[col0] ?? '').trim();
}

function parseNumber(raw: string): number | null {
  const cleaned = (raw || '').replace(/[^\d.,-]/g, '').replace(',', '.').trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function extractTargetFromEssentialHeader(headerText: string, fallback: number): number {
  // Matches "(40/40)" or "(0/4)" or "(6/6)"
  const match = headerText.match(/\(\s*\d+\s*\/\s*(\d+)\s*\)/);
  if (match?.[1]) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fallback;
}

/**
 * Dynamically detects the row and column anchors of a Team Sadaqa distribution sheet
 * so parsing and writing remain resilient even if rows shift slightly.
 */
export function detectSheetAnchors(grid: string[][]): SheetAnchors {
  const anchors: SheetAnchors = {
    essentialsHeaderRow: 2,
    essentialsDataStartRow: 5,
    essentialsDataEndRow: 21,
    breadNameCol: 1,
    breadQtyCol: 2,
    meatNameCol: 4,
    meatQtyCol: 5,
    cheeseNameCol: 7,
    cheeseQtyCol: 8,
    restHeaderRow: 25,
    restDataStartRow: 26,
    restNameCol: 1,
    restProductCol: 2,
    restQtyCol: 3,
    restCustomCol: 4,
    catalogProductCol: 6,
    catalogRemainingCol: 7,
  };

  // 1. Find essentials title row ("Pane" + "Affettati" + "Formaggio")
  for (let r = 1; r <= Math.min(grid.length, 15); r++) {
    const row = grid[r - 1] || [];
    const normalizedCells = row.map((c) => normalizeSearch(String(c || '')));
    const breadCol = normalizedCells.findIndex((c) => c.includes('pane'));
    const meatCol = normalizedCells.findIndex((c) => c.includes('affettat'));
    const cheeseCol = normalizedCells.findIndex((c) => c.includes('formaggi'));

    if (breadCol !== -1 && (meatCol !== -1 || cheeseCol !== -1)) {
      anchors.essentialsHeaderRow = r;
      anchors.breadNameCol = breadCol;
      anchors.breadQtyCol = breadCol + 1;
      if (meatCol !== -1) {
        anchors.meatNameCol = meatCol;
        anchors.meatQtyCol = meatCol + 1;
      }
      if (cheeseCol !== -1) {
        anchors.cheeseNameCol = cheeseCol;
        anchors.cheeseQtyCol = cheeseCol + 1;
      }
      break;
    }
  }

  // 2. Find essentials "Nome | Quantità" sub-header row just below essentialsHeaderRow
  for (let r = anchors.essentialsHeaderRow + 1; r <= Math.min(grid.length, anchors.essentialsHeaderRow + 5); r++) {
    const nameCell = normalizeSearch(getCell(grid, r, anchors.breadNameCol));
    const qtyCell = normalizeSearch(getCell(grid, r, anchors.breadQtyCol));
    if (nameCell.startsWith('nome') && qtyCell.includes('quantit')) {
      anchors.essentialsDataStartRow = r + 1;
      break;
    }
  }

  // 3. Find "IL RESTO DELLA SPESA" / "Nome | Prodotto | Quantità Raggiunta" table header
  const isNameHeader = (c: string) =>
    c === 'nome' || c.startsWith('nome ') || c.startsWith('nome:') || c.startsWith('volontari');
  const isProductHeader = (c: string) =>
    c === 'prodotto' || c === 'prodotti' || c.startsWith('prodotto ') || c.startsWith('prodotto:');

  for (let r = anchors.essentialsDataStartRow; r <= grid.length; r++) {
    const row = grid[r - 1] || [];
    const joined = normalizeSearch(row.join(' '));

    if (joined.includes('scrivi che cosa porti') || joined.includes('resto della spesa')) {
      if (r - 1 < anchors.essentialsDataEndRow || anchors.essentialsDataEndRow === 21) {
        anchors.essentialsDataEndRow = Math.min(anchors.essentialsDataEndRow, r - 1);
      }
    }

    const normCells = row.map((c) => normalizeSearch(String(c || '')));
    const nomeIdx = normCells.findIndex((c) => isNameHeader(c));
    const prodIdx = normCells.findIndex((c, idx) => idx > nomeIdx && isProductHeader(c));
    if (nomeIdx !== -1 && prodIdx !== -1) {
      anchors.restHeaderRow = r;
      anchors.restDataStartRow = r + 1;
      anchors.restNameCol = nomeIdx;
      anchors.restProductCol = prodIdx;
      anchors.restQtyCol = prodIdx + 1;

      const customIdx = normCells.findIndex(
        (c, idx) => idx > prodIdx && (c.includes('non in lista') || c.includes('altro prodotto'))
      );
      anchors.restCustomCol = customIdx !== -1 ? customIdx : prodIdx + 2;

      const catalogProdIdx = normCells.findIndex(
        (c, idx) => idx > anchors.restCustomCol && isProductHeader(c)
      );
      if (catalogProdIdx !== -1) {
        anchors.catalogProductCol = catalogProdIdx;
        anchors.catalogRemainingCol = catalogProdIdx + 1;
      }

      // Ensure essentialsDataEndRow stops strictly before the reminder/rest section
      if (anchors.essentialsDataEndRow >= r) {
        anchors.essentialsDataEndRow = Math.max(anchors.essentialsDataStartRow, r - 3);
      }
      break;
    }
  }

  // Refine essentialsDataEndRow: find first banner row ("SCRIVI..." or "IL RESTO...") between start and restHeader
  for (let r = anchors.essentialsDataStartRow; r < anchors.restHeaderRow; r++) {
    const bVal = normalizeSearch(getCell(grid, r, anchors.breadNameCol));
    if (bVal.includes('scrivi che cosa porti') || bVal.includes('resto della spesa')) {
      anchors.essentialsDataEndRow = r - 1;
      break;
    }
  }

  return anchors;
}

/**
 * Matches a product name from the Sheet against catalog products
 */
export function matchCatalogProduct(
  rawName: string,
  products: ProductItem[]
): ProductItem | undefined {
  const key = normalizeProductKey(rawName);
  if (!key) return undefined;

  // 1. Exact normalized key match against sheetName or display name
  const exact = products.find(
    (p) =>
      normalizeProductKey(p.sheetName || p.name) === key ||
      normalizeProductKey(p.name) === key
  );
  if (exact) return exact;

  // 2. Match stripping parenthetical hints (e.g. "Frutta Morbida (es. banane)" <-> "Frutta Morbida", "Tè Caldo (termos)" <-> "Tè Caldo")
  const stripParens = (s: string) =>
    normalizeProductKey(s.replace(/\([^)]*\)/g, ' '));
  const strippedInput = stripParens(rawName);

  const parenMatch = products.find((p) => {
    const sp = stripParens(p.name);
    const ss = stripParens(p.sheetName || p.name);
    return (
      (sp.length >= 4 && sp === strippedInput) ||
      (ss.length >= 4 && ss === strippedInput)
    );
  });
  if (parenMatch) return parenMatch;

  // 3. Explicit safe Team Sadaqa product aliases (handles common Italian volunteer wording without false collisions)
  const PRODUCT_ALIAS_GROUPS: { id: string; aliases: string[] }[] = [
    { id: 'bread', aliases: ['pane', 'panini', 'panino', 'pane senza alcol', 'filoni', 'baguette'] },
    { id: 'meat', aliases: ['affettati', 'affettato', 'affettati halal', 'salumi halal'] },
    { id: 'cheese', aliases: ['formaggio', 'formaggi', 'sottilette'] },
    { id: 'juice-large', aliases: ['succo', 'succo grande'] },
    { id: 'juice-brik', aliases: ['succo brik', 'succhi brik', 'succo brick', 'brik'] },
    { id: 'napkins', aliases: ['tovaglioli', 'tovagliolo'] },
    { id: 'tissues', aliases: ['fazzoletti', 'fazzoletto'] },
    { id: 'wipes', aliases: ['salviette', 'salviette umidificate'] },
    { id: 'water', aliases: ['acqua', 'bottigliette acqua', 'bottiglie acqua', 'acqua naturale'] },
    { id: 'snacks', aliases: ['merendine', 'merendina', 'merendine halal'] },
    { id: 'soft-fruit', aliases: ['frutta', 'frutta morbida', 'banane'] },
    { id: 'cups-plastic', aliases: ['bicchieri di plastica', 'bicchieri plastica'] },
    { id: 'cups-paper', aliases: ['bicchieri di carta', 'bicchieri carta'] },
    { id: 'hot-tea', aliases: ['te', 'te caldo', 'the', 'the caldo'] },
    { id: 'soup', aliases: ['zuppa', 'zuppe'] },
    { id: 'milk', aliases: ['latte'] },
    { id: 'underwear', aliases: ['intimo'] },
    { id: 'socks', aliases: ['calze', 'calzini'] },
    { id: 'clothes', aliases: ['vestiti', 'abiti'] },
    { id: 'shoes', aliases: ['scarpe'] },
    { id: 'pads', aliases: ['assorbenti'] },
    { id: 'salad', aliases: ['insalata'] },
  ];

  for (const group of PRODUCT_ALIAS_GROUPS) {
    if (group.aliases.includes(key) || group.aliases.includes(strippedInput)) {
      const hit = products.find(
        (p) =>
          p.id === group.id ||
          group.aliases.includes(normalizeProductKey(p.name)) ||
          group.aliases.includes(normalizeProductKey(p.sheetName || p.name))
      );
      if (hit) return hit;
    }
  }

  return undefined;
}

/**
 * Infers sensible unit for a product row imported from Google Sheet column G
 */
function inferUnit(name: string, existing?: ProductItem): string {
  if (existing?.unit) return existing.unit;
  const k = normalizeProductKey(name);
  if (k.includes('succo brik')) return 'brik';
  if (k.includes('succo') || k.includes('latte')) return 'bt';
  if (k.includes('acqua')) return 'bottigliette';
  if (k.includes('tovagliol') || k.includes('fazzolett')) return 'pacchetti';
  if (k.includes('salviet') || k.includes('affettat') || k.includes('formaggi')) return 'confezioni';
  if (k.includes('te caldo')) return 'termos';
  if (k.includes('zuppa')) return 'contenitori';
  return 'pz';
}

/**
 * Parses a full Team Sadaqa Google Sheet grid (A1:I100) into normalized webapp products & pledges,
 * preserving exact cell coordinates so edits/deletes from the webapp sync bilaterally.
 */
export function parseTeamSadaqaSheet(
  grid: string[][],
  distributionId: DistributionDay,
  existingProducts: ProductItem[] = []
): ParsedSheetResult {
  const anchors = detectSheetAnchors(grid);

  // Extract optional logistics header from Row 1
  const headerCell = getCell(grid, 1, anchors.breadNameCol) || getCell(grid, 1, 0);
  const timeMeetingMatch = headerCell.match(/ora incontro:\s*(\d{1,2}[:.]\d{2})/i);
  const timeDepMatch = headerCell.match(/partenza:\s*(\d{1,2}[:.]\d{2})/i);
  const locMatch = headerCell.match(/luogo d'incontro:\s*([^\n]+)/i);

  const headerMeta = {
    titleLine: headerCell.split('\n')[0]?.trim(),
    timeMeeting: timeMeetingMatch?.[1]?.replace('.', ':'),
    timeDeparture: timeDepMatch?.[1]?.replace('.', ':'),
    locationMeeting: locMatch?.[1]?.trim(),
  };

  // 1. Parse the 3 essentials headers and targets
  const breadHeader = getCell(grid, anchors.essentialsHeaderRow, anchors.breadNameCol);
  const meatHeader = getCell(grid, anchors.essentialsHeaderRow, anchors.meatNameCol);
  const cheeseHeader = getCell(grid, anchors.essentialsHeaderRow, anchors.cheeseNameCol);

  const existingBread = existingProducts.find((p) => p.id === 'bread');
  const existingMeat = existingProducts.find((p) => p.id === 'meat');
  const existingCheese = existingProducts.find((p) => p.id === 'cheese');

  const parsedProducts: ProductItem[] = [
    {
      id: 'bread',
      name: existingBread?.name || 'Pane (senza alcol)',
      sheetName: breadHeader || 'Pane (senza alcol)',
      category: 'essential',
      targetQuantity: extractTargetFromEssentialHeader(breadHeader, existingBread?.targetQuantity || 40),
      unit: existingBread?.unit || 'pz',
      description: existingBread?.description || 'Filone, baguette o pagnotte senza alcol etilico aggiunto',
    },
    {
      id: 'meat',
      name: existingMeat?.name || 'Affettati Halal',
      sheetName: meatHeader || 'Affettati Halal',
      category: 'essential',
      targetQuantity: extractTargetFromEssentialHeader(meatHeader, existingMeat?.targetQuantity || 4),
      unit: existingMeat?.unit || 'confezioni',
      description: existingMeat?.description || 'Tacchino, pollo o manzo certificati Halal',
    },
    {
      id: 'cheese',
      name: existingCheese?.name || 'Formaggio (conf. da 7 pezzi)',
      sheetName: cheeseHeader || 'Formaggio (conf. da 7pezzi)',
      category: 'essential',
      targetQuantity: extractTargetFromEssentialHeader(cheeseHeader, existingCheese?.targetQuantity || 6),
      unit: existingCheese?.unit || 'confezioni',
      description: existingCheese?.description || 'Formaggio a fette o porzioni pratiche',
    },
  ];

  // 2. First pass over "IL RESTO DELLA SPESA" volunteer rows to know promised sums per product in Column C
  //    (Column H's SUMIF formula in Google Sheets counts Column C entries)
  const restEntries: {
    rowIndex: number;
    volunteerName: string;
    isUnnamed: boolean;
    rawProduct: string;
    rawCustom: string;
    qty: number;
    hasExplicitQty: boolean;
  }[] = [];

  const promisedByNormKey = new Map<string, number>();

  for (let r = anchors.restDataStartRow; r <= grid.length; r++) {
    const name = getCell(grid, r, anchors.restNameCol);
    const prod = getCell(grid, r, anchors.restProductCol);
    const qtyRaw = getCell(grid, r, anchors.restQtyCol);
    const customProd = getCell(grid, r, anchors.restCustomCol);

    if (!name && !prod && !customProd) continue;

    const parsedQty = parseNumber(qtyRaw);
    const effectiveQty = parsedQty !== null && parsedQty > 0 ? parsedQty : 0;

    if (prod && effectiveQty > 0) {
      const k = normalizeProductKey(prod);
      promisedByNormKey.set(k, (promisedByNormKey.get(k) || 0) + effectiveQty);
    }

    // Include row if volunteer wrote a name OR selected/typed a product (so unnamed Sheet edits still update product totals!)
    if (name || prod || customProd) {
      restEntries.push({
        rowIndex: r,
        volunteerName: name || 'Volontario (dal Foglio)',
        isUnnamed: !name,
        rawProduct: prod,
        rawCustom: customProd,
        qty: effectiveQty,
        hasExplicitQty: parsedQty !== null && parsedQty > 0,
      });
    }
  }

  // 3. Parse Catalog & Remaining Quantities in Column G & H
  const seenIds = new Set<string>(['bread', 'meat', 'cheese']);

  for (let r = anchors.restDataStartRow; r <= grid.length; r++) {
    const rawCatalogName = (grid[r - 1]?.[anchors.catalogProductCol] ?? '') as string;
    const trimmedName = rawCatalogName.trim();
    if (!trimmedName) continue;

    const remainingRaw = getCell(grid, r, anchors.catalogRemainingCol);
    const remainingNum = parseNumber(remainingRaw);

    const existingMatch = matchCatalogProduct(trimmedName, existingProducts);
    const normKey = normalizeProductKey(trimmedName);
    const promisedInRest = promisedByNormKey.get(normKey) || 0;

    // Because Column H is "Quantità Rimanente" (e.g. 34 when 6 of 40 Succo Brik were pledged),
    // targetQuantity = remaining + promised!
    const computedTarget =
      remainingNum !== null
        ? Math.max(0, remainingNum + promisedInRest)
        : existingMatch?.targetQuantity ?? 0;

    const slugId =
      existingMatch?.id ||
      'sheet-' + normKey.replace(/\s+/g, '-').slice(0, 32) ||
      `sheet-row-${r}`;

    if (seenIds.has(slugId)) continue;
    seenIds.add(slugId);

    parsedProducts.push({
      id: slugId,
      name: cleanSheetProductDisplayName(trimmedName),
      sheetName: rawCatalogName, // Preserve EXACT cell text (including emojis/trailing space) for SUMIF!
      category: 'other',
      targetQuantity: computedTarget,
      unit: inferUnit(trimmedName, existingMatch),
    });
  }

  // Keep any extra admin-defined products if sheet catalog was empty
  if (parsedProducts.length <= 3 && existingProducts.length > 3) {
    for (const p of existingProducts) {
      if (!seenIds.has(p.id)) {
        parsedProducts.push(p);
        seenIds.add(p.id);
      }
    }
  }

  // 4. Collect all volunteer pledges grouped by normalized volunteer name
  // Separate anonymous rows so distinct anonymous volunteers never merge or erase each other
  const volunteerMap = new Map<
    string,
    {
      displayName: string;
      items: PledgeItem[];
      sheetRowRefs: SheetCellRef[];
    }
  >();

  const ensureVolunteer = (rawName: string, rowScopeKey: string, forceUnnamed = false) => {
    const display = rawName.trim();
    const norm = normalizeSearch(display).replace(/[.\s]+/g, ' ').trim();
    const isAnon = forceUnnamed || !display || norm.includes('anonim') || norm.includes('dal foglio');
    const key = isAnon ? `anon-${rowScopeKey}` : norm;
    let entry = volunteerMap.get(key);
    if (!entry) {
      entry = {
        displayName: forceUnnamed ? 'Volontario (dal Foglio)' : isAnon ? 'Volontario anonimo' : display,
        items: [],
        sheetRowRefs: [],
      };
      volunteerMap.set(key, entry);
    }
    return entry;
  };

  // 4a. Parse the 3 essential columns (rows essentialsDataStartRow .. essentialsDataEndRow)
  const essentialColumns: {
    section: 'bread' | 'meat' | 'cheese';
    productId: string;
    nameCol: number;
    qtyCol: number;
  }[] = [
    { section: 'bread', productId: 'bread', nameCol: anchors.breadNameCol, qtyCol: anchors.breadQtyCol },
    { section: 'meat', productId: 'meat', nameCol: anchors.meatNameCol, qtyCol: anchors.meatQtyCol },
    { section: 'cheese', productId: 'cheese', nameCol: anchors.cheeseNameCol, qtyCol: anchors.cheeseQtyCol },
  ];

  for (const colDef of essentialColumns) {
    const product = parsedProducts.find((p) => p.id === colDef.productId)!;
    const colStartLetter = colIndexToLetter(colDef.nameCol);
    const colEndLetter = colIndexToLetter(colDef.qtyCol);

    for (let r = anchors.essentialsDataStartRow; r <= anchors.essentialsDataEndRow; r++) {
      const name = getCell(grid, r, colDef.nameCol);
      const qtyNum = parseNumber(getCell(grid, r, colDef.qtyCol));
      if (qtyNum === null || qtyNum <= 0) continue;

      const cellRef: SheetCellRef = {
        section: colDef.section,
        rowIndex: r,
        range: `${colStartLetter}${r}:${colEndLetter}${r}`,
      };

      const vol = ensureVolunteer(name || 'Volontario (dal Foglio)', `${colDef.section}-${r}`, !name);
      vol.items.push({
        productId: product.id,
        productName: product.name,
        quantity: qtyNum,
        unit: product.unit,
        sheetRef: cellRef,
      });
      vol.sheetRowRefs.push(cellRef);
    }
  }

  // 4b. Parse "IL RESTO DELLA SPESA" rows (associating BOTH Column C dropdowns AND Column E entries to catalog products when they match)
  const restStartLetter = colIndexToLetter(anchors.restNameCol);
  const restEndLetter = colIndexToLetter(anchors.restCustomCol);

  for (const entry of restEntries) {
    const cellRef: SheetCellRef = {
      section: 'rest',
      rowIndex: entry.rowIndex,
      range: `${restStartLetter}${entry.rowIndex}:${restEndLetter}${entry.rowIndex}`,
    };

    const vol = ensureVolunteer(entry.volunteerName, `rest-${entry.rowIndex}`, entry.isUnnamed);
    vol.sheetRowRefs.push(cellRef);

    const qty = entry.hasExplicitQty ? entry.qty : 1;
    let addedProductId: string | null = null;

    if (entry.rawProduct) {
      const matched = matchCatalogProduct(entry.rawProduct, parsedProducts);
      const productId =
        matched?.id || `custom-${normalizeProductKey(entry.rawProduct).replace(/\s+/g, '-') || entry.rowIndex}`;
      const displayName = matched ? matched.name : cleanSheetProductDisplayName(entry.rawProduct);
      addedProductId = productId;
      vol.items.push({
        productId,
        productName: displayName,
        quantity: qty,
        unit: matched?.unit || 'pz',
        isCustom: !matched,
        sheetRef: cellRef,
      });
    }

    if (entry.rawCustom) {
      const matchedCustom = matchCatalogProduct(entry.rawCustom, parsedProducts);
      const customKey = normalizeProductKey(entry.rawCustom);
      const customProductId =
        matchedCustom?.id || `custom-${customKey.replace(/\s+/g, '-') || entry.rowIndex}`;

      // Avoid duplicating if the volunteer wrote the exact same product in both Column C and Column E
      if (customProductId !== addedProductId) {
        vol.items.push({
          productId: customProductId,
          productName: matchedCustom ? matchedCustom.name : cleanSheetProductDisplayName(entry.rawCustom),
          quantity: qty,
          unit: matchedCustom?.unit || 'pz',
          isCustom: !matchedCustom,
          sheetRef: cellRef,
        });
      }
    }

    if (!entry.rawProduct && !entry.rawCustom) {
      // Volunteer wrote only their name in "IL RESTO DELLA SPESA" (e.g. "ahmed", "Ali.K")
      vol.items.push({
        productId: 'presence-only',
        productName: 'Presenza / Supporto distribuzione',
        quantity: 1,
        unit: '',
        isCustom: false,
        sheetRef: cellRef,
      });
    }
  }

  // Convert grouped volunteers into stable Pledge records
  const pledges: Pledge[] = [];
  let idx = 1;
  for (const [key, vol] of volunteerMap.entries()) {
    const normDisplay = normalizeSearch(vol.displayName);
    const isAnon = normDisplay.includes('anonim') || normDisplay.includes('dal foglio');
    pledges.push({
      id: `sheet-${distributionId}-${key.replace(/[^a-z0-9]/g, '-')}-${idx++}`,
      distributionId,
      volunteerName: vol.displayName,
      isAnonymous: isAnon,
      createdAt: new Date().toISOString(),
      items: vol.items,
      source: 'sheet',
      pendingSheetSync: false,
      sheetRowRefs: vol.sheetRowRefs,
    });
  }

  return {
    anchors,
    products: parsedProducts,
    pledges,
    headerMeta,
  };
}

/**
 * Plans exact Google Sheets batchUpdate cell writes to append a new pledge into the Team Sadaqa sheet
 * WITHOUT touching any formula cells (Row 2 headers or Column H Quantità Rimanente).
 */
export function buildSheetAppendUpdates(
  grid: string[][],
  tabName: string,
  volunteerName: string,
  isAnonymous: boolean,
  items: PledgeItem[],
  catalogProducts: ProductItem[]
): { updates: SheetValueUpdate[]; assignedRefs: SheetCellRef[] } {
  const anchors = detectSheetAnchors(grid);
  const updates: SheetValueUpdate[] = [];
  const assignedRefs: SheetCellRef[] = [];

  const sheetDisplayName = sanitizeSheetText(
    isAnonymous ? 'Volontario anonimo' : volunteerName
  );

  // Track used rows in this batch so multiple items in one pledge don't collide
  const usedBreadRows = new Set<number>();
  const usedMeatRows = new Set<number>();
  const usedCheeseRows = new Set<number>();
  const usedRestRows = new Set<number>();

  const findNextEmptyEssentialRow = (
    nameCol: number,
    qtyCol: number,
    usedSet: Set<number>
  ): number | null => {
    for (let r = anchors.essentialsDataStartRow; r <= anchors.essentialsDataEndRow; r++) {
      if (usedSet.has(r)) continue;
      if (!getCell(grid, r, nameCol) && !getCell(grid, r, qtyCol)) {
        usedSet.add(r);
        return r;
      }
    }
    return null;
  };

  const findNextEmptyRestRow = (): number => {
    const maxScan = Math.max(grid.length + 25, anchors.restDataStartRow + 40);
    for (let r = anchors.restDataStartRow; r <= maxScan; r++) {
      if (usedRestRows.has(r)) continue;
      const n = getCell(grid, r, anchors.restNameCol);
      const p = getCell(grid, r, anchors.restProductCol);
      const q = getCell(grid, r, anchors.restQtyCol);
      const c = getCell(grid, r, anchors.restCustomCol);
      if (!n && !p && !q && !c) {
        usedRestRows.add(r);
        return r;
      }
    }
    const fallback = maxScan + 1;
    usedRestRows.add(fallback);
    return fallback;
  };

  for (const item of items) {
    const qty = Number(item.quantity) || 0;
    if (qty <= 0) continue;

    if (item.productId === 'bread' || item.productId === 'meat' || item.productId === 'cheese') {
      const colCfg =
        item.productId === 'bread'
          ? { section: 'bread' as const, nameCol: anchors.breadNameCol, qtyCol: anchors.breadQtyCol, used: usedBreadRows }
          : item.productId === 'meat'
          ? { section: 'meat' as const, nameCol: anchors.meatNameCol, qtyCol: anchors.meatQtyCol, used: usedMeatRows }
          : { section: 'cheese' as const, nameCol: anchors.cheeseNameCol, qtyCol: anchors.cheeseQtyCol, used: usedCheeseRows };

      const targetRow = findNextEmptyEssentialRow(colCfg.nameCol, colCfg.qtyCol, colCfg.used);
      if (targetRow !== null) {
        const a1 = `${colIndexToLetter(colCfg.nameCol)}${targetRow}:${colIndexToLetter(colCfg.qtyCol)}${targetRow}`;
        updates.push({
          range: formatSheetRange(tabName, a1),
          values: [[sheetDisplayName, qty]],
        });
        assignedRefs.push({
          section: colCfg.section,
          rowIndex: targetRow,
          range: a1,
        });
        continue;
      }
    }

    // Otherwise write into "IL RESTO DELLA SPESA" (columns B..E)
    const restRow = findNextEmptyRestRow();
    const a1 = `${colIndexToLetter(anchors.restNameCol)}${restRow}:${colIndexToLetter(anchors.restCustomCol)}${restRow}`;

    const matchedCatalog =
      !item.isCustom
        ? catalogProducts.find((p) => p.id === item.productId) ||
          matchCatalogProduct(item.productName, catalogProducts)
        : undefined;

    if (matchedCatalog && matchedCatalog.category === 'other') {
      // Use EXACT sheetName (with emoji) so SUMIF formulas in Column H recalculate automatically!
      const exactProductLabel = matchedCatalog.sheetName || matchedCatalog.name;
      updates.push({
        range: formatSheetRange(tabName, a1),
        values: [[sheetDisplayName, exactProductLabel, qty, '']],
      });
    } else {
      // Custom product goes into Column E ("PRODOTTO NON IN LISTA")
      updates.push({
        range: formatSheetRange(tabName, a1),
        values: [[sheetDisplayName, '', qty, sanitizeSheetText(item.productName)]],
      });
    }

    assignedRefs.push({
      section: 'rest',
      rowIndex: restRow,
      range: a1,
    });
  }

  return { updates, assignedRefs };
}

/**
 * Plans exact Google Sheets cell clear operations when deleting or replacing a pledge's rows
 */
export function buildSheetClearUpdates(
  tabName: string,
  refs: SheetCellRef[]
): SheetValueUpdate[] {
  return refs.map((ref) => {
    const emptyRow = ref.section === 'rest' ? ['', '', '', ''] : ['', ''];
    return {
      range: formatSheetRange(tabName, ref.range),
      values: [emptyRow],
    };
  });
}

/**
 * Auto-detects Wednesday and Friday tab names from a spreadsheet's tab list
 */
export function detectDistributionTabs(tabNames: string[]): {
  wednesdayTabName: string;
  fridayTabName: string;
} {
  const wed =
    tabNames.find((t) => normalizeSearch(t).includes('mercoled')) ||
    tabNames.find((t) => normalizeSearch(t).includes('san babila')) ||
    tabNames[0] ||
    'Distribuzione Mercoledì';

  const fri =
    tabNames.find((t) => normalizeSearch(t).includes('venerd')) ||
    tabNames.find((t) => normalizeSearch(t).includes('repubblica') || normalizeSearch(t).includes('centrale')) ||
    tabNames[1] ||
    tabNames[0] ||
    'Distribuzione Venerdì';

  return { wednesdayTabName: wed, fridayTabName: fri };
}

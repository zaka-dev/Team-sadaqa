import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import type {
  DistributionDay,
  DistributionState,
  VolunteerRegistryEntry,
  Pledge,
  ProductItem,
  SheetCellRef,
  SheetSyncConfig,
} from './src/types/index.ts';
import { searchVolunteerSuggestions } from './src/utils/distributionLogic.ts';
import {
  extractSpreadsheetId,
  parseCsvToGrid,
  parseTeamSadaqaSheet,
  buildSheetAppendUpdates,
  buildSheetClearUpdates,
  detectDistributionTabs,
} from './src/utils/sheetSyncLogic.ts';
import type { SheetValueUpdate } from './src/utils/sheetSyncLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'sadaqa-db.json');

// Initial seed data aligned with the real Team Sadaqa Google Sheet
const initialSeedData = {
  currentDistribution: 'friday' as const,
  adminPassword: process.env.ADMIN_PASSWORD || 'sadaqa2024',
  distributions: {
    wednesday: {
      id: 'wednesday' as const,
      name: 'Mercoledì',
      fullTitle: 'Distribuzione Mercoledì',
      timeMeeting: '19:00',
      timeDeparture: '19:30',
      deadline: '18:00',
      locationMeeting: 'Viale Brianza 36, Milano',
      destination: 'San Babila',
      mapsUrl: 'https://maps.google.com/?q=Viale+Brianza+36+Milano',
      isActive: true,
    },
    friday: {
      id: 'friday' as const,
      name: 'Venerdì',
      fullTitle: 'Distribuzione Venerdì',
      timeMeeting: '19:00',
      timeDeparture: '19:30',
      deadline: '18:00',
      locationMeeting: 'Viale Brianza 36, Milano',
      destination: 'Centrale / Repubblica',
      mapsUrl: 'https://maps.google.com/?q=Viale+Brianza+36+Milano',
      isActive: true,
    },
  },
  products: [
    {
      id: 'bread',
      name: 'Pane (senza alcol)',
      sheetName: 'Pane (senza alcol)',
      category: 'essential' as const,
      targetQuantity: 40,
      unit: 'pz',
      description: 'Filone, baguette o pagnotte senza alcol etilico aggiunto',
    },
    {
      id: 'meat',
      name: 'Affettati Halal',
      sheetName: 'Affettati Halal',
      category: 'essential' as const,
      targetQuantity: 4,
      unit: 'confezioni',
      description: 'Tacchino, pollo o manzo certificati Halal',
    },
    {
      id: 'cheese',
      name: 'Formaggio (conf. da 7 pezzi)',
      sheetName: 'Formaggio (conf. da 7pezzi)',
      category: 'essential' as const,
      targetQuantity: 6,
      unit: 'confezioni',
      description: 'Formaggio a fette o porzioni pratiche',
    },
    // Altri prodotti dal Google Sheet ufficiale Team Sadaqa
    { id: 'juice-large', name: 'Succo', sheetName: 'Succo', category: 'other' as const, targetQuantity: 4, unit: 'bt' },
    { id: 'juice-brik', name: 'Succo Brik', sheetName: 'Succo Brik 🧃', category: 'other' as const, targetQuantity: 40, unit: 'brik' },
    { id: 'napkins', name: 'Tovaglioli', sheetName: 'Tovaglioli 🗳️ ', category: 'other' as const, targetQuantity: 40, unit: 'pacchetti' },
    { id: 'tissues', name: 'Fazzoletti', sheetName: 'Fazzoletti ', category: 'other' as const, targetQuantity: 40, unit: 'pacchetti' },
    { id: 'wipes', name: 'Salviette', sheetName: 'Salviette', category: 'other' as const, targetQuantity: 40, unit: 'conf' },
    { id: 'water', name: 'Acqua', sheetName: 'Acqua 🍶', category: 'other' as const, targetQuantity: 40, unit: 'bottigliette' },
    { id: 'snacks', name: 'Merendine Halal', sheetName: 'Merendine Halal 🥐 ', category: 'other' as const, targetQuantity: 40, unit: 'pz' },
    { id: 'soft-fruit', name: 'Frutta Morbida', sheetName: 'Frutta Morbida', category: 'other' as const, targetQuantity: 40, unit: 'pz' },
    { id: 'cups-plastic', name: 'Bicchieri di plastica', sheetName: 'Bicchieri di plastica', category: 'other' as const, targetQuantity: 40, unit: 'pz' },
    { id: 'cups-paper', name: 'Bicchieri di carta', sheetName: 'Bicchieri di carta', category: 'other' as const, targetQuantity: 40, unit: 'pz' },
    { id: 'hot-tea', name: 'Tè Caldo', sheetName: 'Tè Caldo 🍵 ', category: 'other' as const, targetQuantity: 2, unit: 'termos' },
    { id: 'soup', name: 'Zuppa', sheetName: 'Zuppa 🍲 ', category: 'other' as const, targetQuantity: 2, unit: 'contenitori' },
    { id: 'milk', name: 'Latte', sheetName: 'Latte 🥛 ', category: 'other' as const, targetQuantity: 4, unit: 'bt' },
    { id: 'underwear', name: 'Intimo', sheetName: 'Intimo', category: 'other' as const, targetQuantity: 5, unit: 'pz' },
    { id: 'socks', name: 'Calze', sheetName: 'Calze 🧦 ', category: 'other' as const, targetQuantity: 10, unit: 'pz' },
    { id: 'clothes', name: 'Vestiti', sheetName: 'Vestiti 👕 ', category: 'other' as const, targetQuantity: 5, unit: 'pz' },
    { id: 'shoes', name: 'Scarpe', sheetName: 'Scarpe 👟 ', category: 'other' as const, targetQuantity: 5, unit: 'pz' },
    { id: 'pads', name: 'Assorbenti', sheetName: 'Assorbenti ', category: 'other' as const, targetQuantity: 5, unit: 'conf' },
    { id: 'salad', name: 'Insalata', sheetName: 'Insalata', category: 'other' as const, targetQuantity: 5, unit: 'pz' },
  ] as ProductItem[],
  volunteersRegistry: [
    { id: 'vol-1', firstName: 'Zakariya', lastName: 'Khaissar', phone: '+39 340 1234567', notes: 'Coordinatore Viale Brianza', createdAt: '2026-01-10' },
    { id: 'vol-2', firstName: 'Amina', lastName: 'Benali', phone: '+39 333 9876543', notes: 'Porta frutta e biscotti', createdAt: '2026-01-15' },
    { id: 'vol-3', firstName: 'Omar', lastName: 'Mansouri', phone: '+39 328 5551234', notes: 'Auto disponibile per carichi', createdAt: '2026-02-01' },
    { id: 'vol-4', firstName: 'Fatima', lastName: 'Rami', phone: '+39 347 8889900', notes: 'Preparazione panini', createdAt: '2026-02-05' },
    { id: 'vol-5', firstName: 'Youssef', lastName: 'Hamid', phone: '+39 349 2233445', notes: 'Volontario da 2 anni', createdAt: '2026-02-10' },
    { id: 'vol-6', firstName: 'Sara', lastName: 'Tariq', phone: '+39 331 4455667', notes: 'Tè caldo e bevande', createdAt: '2026-02-12' },
    { id: 'vol-7', firstName: 'Bilal', lastName: 'Daoudi', phone: '+39 320 7766554', notes: 'Puntualissimo ore 19', createdAt: '2026-02-14' },
    { id: 'vol-8', firstName: 'Nour', lastName: 'El Idrissi', phone: '+39 342 1122334', notes: 'Supporto logistica', createdAt: '2026-02-18' },
  ] as VolunteerRegistryEntry[],
  pledges: [
    {
      id: 'pledge-init-1',
      distributionId: 'friday' as const,
      volunteerId: 'vol-1',
      volunteerName: 'Zakariya K.',
      isAnonymous: false,
      notes: 'Porto anche cartoni per distribuire',
      createdAt: '2026-10-30T10:00:00.000Z',
      items: [
        { productId: 'milk', productName: 'Latte', quantity: 5, unit: 'bt' },
        { productId: 'bread', productName: 'Pane (senza alcol)', quantity: 15, unit: 'pz' },
      ],
      userToken: 'demo-token-zakariya',
      source: 'webapp' as const,
    },
    {
      id: 'pledge-init-2',
      distributionId: 'friday' as const,
      volunteerId: 'vol-4',
      volunteerName: 'Fatima R.',
      isAnonymous: false,
      notes: '',
      createdAt: '2026-10-30T11:30:00.000Z',
      items: [
        { productId: 'meat', productName: 'Affettati Halal', quantity: 2, unit: 'conf' },
        { productId: 'cheese', productName: 'Formaggio (conf. da 7 pezzi)', quantity: 3, unit: 'conf' },
      ],
      userToken: 'demo-token-fatima',
      source: 'webapp' as const,
    },
    {
      id: 'pledge-init-3',
      distributionId: 'wednesday' as const,
      volunteerId: 'vol-2',
      volunteerName: 'Amina B.',
      isAnonymous: false,
      notes: '',
      createdAt: '2026-10-28T09:15:00.000Z',
      items: [
        { productId: 'bread', productName: 'Pane (senza alcol)', quantity: 20, unit: 'pz' },
        { productId: 'soft-fruit', productName: 'Frutta Morbida', quantity: 20, unit: 'pz' },
      ],
      userToken: 'demo-token-amina',
      source: 'webapp' as const,
    },
  ] as Pledge[],
  settings: {
    whatsappPhone: '+393401234567',
    videoGuideUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    coordinatorName: 'Team Sadaqa Coordinamento',
    noticeBanner: 'Scrivi che cosa porti entro le 18:00 per favore! Ritrovo alle 19:00 a Viale Brianza 36.',
    sheetSync: {
      spreadsheetId: '',
      spreadsheetTitle: '',
      wednesdayTabName: '',
      fridayTabName: '',
      autoSyncEnabled: true,
    } as SheetSyncConfig,
  },
  verses: [
    {
      arabic: 'فَاسْتَبِقُوا الْخَيْرَاتِ',
      translation: '«Gareggiate dunque nelle opere di bene.»',
      reference: 'Corano 2:148',
      surahNumber: 2,
      ayahNumber: 148,
    },
    {
      arabic: 'مَّثَلُ الَّذِينَ يُنفِقُونَ أَمْوَالَهُمْ فِي سَبِيلِ اللَّهِ كَمَثَلِ حَبَّةٍ أَنبَتَتْ سَبْعَ سَنَابِلَ فِي كُلِّ سُنبُلَةٍ مِّائَةُ حَبَّةٍ',
      translation: '«Coloro che spendono i loro beni nella causa di Allah sono simili a un granello che fa nascere sette spighe, e in ciascuna spiga ci sono cento chicchi.»',
      reference: 'Corano 2:261',
      surahNumber: 2,
      ayahNumber: 261,
    },
    {
      arabic: 'وَمَا تُقَدِّمُوا لِأَنفُسِكُم مِّنْ خَيْرٍ تَجِدُوهُ عِندَ اللَّهِ هُوَ خَيْرًا وَأَعْظَمَ أَجْرًا',
      translation: '«Il bene che avrete compiuto per voi stessi lo ritroverete presso Dio, migliore e accresciuto nella ricompensa.»',
      reference: 'Corano 73:20',
      surahNumber: 73,
      ayahNumber: 20,
    },
    {
      arabic: 'فَمَن يَعْمَلْ مِثْقَالَ ذَرَّةٍ خَيْرًا يَرَهُ',
      translation: '«Chiunque compie il bene, fosse anche del peso di un granello di polvere, ne vedrà la ricompensa.»',
      reference: 'Corano 99:7',
      surahNumber: 99,
      ayahNumber: 7,
    },
  ],
};

// Database persistence helper
function loadDb() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(initialSeedData, null, 2), 'utf-8');
      return initialSeedData;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!parsed.settings) parsed.settings = { ...initialSeedData.settings };
    if (!parsed.settings.sheetSync) {
      parsed.settings.sheetSync = { ...initialSeedData.settings.sheetSync };
    }
    // Backfill exact sheetName on existing catalog items so SUMIF formulas always match
    if (Array.isArray(parsed.products)) {
      const seedById = new Map(initialSeedData.products.map((p) => [p.id, p]));
      parsed.products = parsed.products.map((p: ProductItem) => {
        if (p.sheetName) return p;
        const seedMatch = seedById.get(p.id);
        return seedMatch?.sheetName ? { ...p, sheetName: seedMatch.sheetName } : p;
      });
    }
    // Always honor ADMIN_PASSWORD env var if provided
    if (process.env.ADMIN_PASSWORD) {
      parsed.adminPassword = process.env.ADMIN_PASSWORD;
    }
    return parsed;
  } catch (err) {
    console.error('Error loading db, falling back to initial seed data', err);
    return initialSeedData;
  }
}

function saveDb(data: any) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving db:', err);
  }
}

let db = loadDb();

// Async mutex queue to serialize Google Sheets read-modify-write & pull operations (prevents row collisions)
let sheetOpQueue: Promise<unknown> = Promise.resolve();
function withSheetLock<T>(task: () => Promise<T>): Promise<T> {
  const run = sheetOpQueue.then(task, task);
  sheetOpQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

// --- GOOGLE SHEETS API HELPERS ---

const GOOGLE_SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+([^\s\r\n]+)$/);
  if (!match) return null;
  return match[1];
}

function quoteA1Tab(tabName: string): string {
  return `'${tabName.replace(/'/g, "''")}'`;
}

class GoogleSheetsApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function fetchSpreadsheetMetadata(spreadsheetId: string, token: string) {
  const url = `${GOOGLE_SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}?fields=properties.title,sheets.properties(sheetId,title)`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg =
      errBody?.error?.message ||
      (res.status === 401
        ? 'Sessione Google scaduta. Accedi nuovamente con Google.'
        : res.status === 403
        ? 'Permessi insufficienti sul Google Sheet selezionato. Assicurati di avere accesso in modifica.'
        : res.status === 404
        ? 'Google Sheet non trovato. Controlla il link o l’ID inserito.'
        : `Errore Google Sheets (${res.status})`);
    throw new GoogleSheetsApiError(res.status, msg);
  }

  const data = await res.json();
  const title: string = data?.properties?.title || 'Google Sheet Team Sadaqa';
  const tabs: string[] = Array.isArray(data?.sheets)
    ? data.sheets.map((s: any) => s?.properties?.title).filter(Boolean)
    : [];

  return { title, tabs };
}

async function fetchSheetTabGrid(
  spreadsheetId: string,
  tabName: string,
  token: string
): Promise<string[][]> {
  const range = `${quoteA1Tab(tabName)}!A1:J100`;
  const url = `${GOOGLE_SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg =
      errBody?.error?.message ||
      (res.status === 401
        ? 'Sessione Google scaduta. Riconnetti il tuo account Google.'
        : `Impossibile leggere il foglio "${tabName}" (${res.status}).`);
    throw new GoogleSheetsApiError(res.status, msg);
  }

  const data = await res.json();
  const values: unknown[][] = Array.isArray(data?.values) ? data.values : [];
  return values.map((row) => row.map((cell) => (cell === null || cell === undefined ? '' : String(cell))));
}

/**
 * Read-only fallback for link-shared Google Sheets ("Anyone with the link can view/edit").
 * Allows ALL volunteers (and refreshed sessions) to see live Sheet edits in real time
 * without requiring an active OAuth access token in browser memory.
 */
async function fetchPublicSheetTabGrid(
  spreadsheetId: string,
  tabName: string
): Promise<string[][] | null> {
  const safeId = extractSpreadsheetId(spreadsheetId);
  if (!safeId || !tabName) return null;

  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
    safeId
  )}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: { Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.1' },
    });
    if (!res.ok) return null;

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      // Private sheet redirected to Google sign-in HTML page
      return null;
    }

    const text = await res.text();
    const trimmed = text.trimStart().toLowerCase();
    if (!trimmed || trimmed.startsWith('<!doctype') || trimmed.startsWith('<html')) {
      return null;
    }

    const grid = parseCsvToGrid(text);
    return grid.length > 0 ? grid : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

let lastPublicAutoPullAt = 0;

async function refreshPublicConfiguredTabs(daysToSync: DistributionDay[]): Promise<number> {
  const cfg: SheetSyncConfig | undefined = db.settings?.sheetSync;
  const spreadsheetId = extractSpreadsheetId(cfg?.spreadsheetId || '');
  if (!spreadsheetId) return 0;

  let synced = 0;
  await withSheetLock(async () => {
    for (const day of daysToSync) {
      const tabName = day === 'wednesday' ? cfg?.wednesdayTabName : cfg?.fridayTabName;
      if (!tabName) continue;
      const grid = await fetchPublicSheetTabGrid(spreadsheetId, tabName);
      if (grid) {
        const result = applyParsedSheetToDb(day, grid, tabName);
        synced += result.pledgeCount;
      }
    }
  });
  return synced;
}

async function batchUpdateSheetCells(
  spreadsheetId: string,
  updates: SheetValueUpdate[],
  token: string
): Promise<void> {
  if (updates.length === 0) return;

  const url = `${GOOGLE_SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values:batchUpdate`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: updates.map((u) => ({
        range: u.range,
        values: u.values,
      })),
    }),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg =
      errBody?.error?.message ||
      (res.status === 401
        ? 'Sessione Google scaduta. Riconnetti il tuo account Google per salvare sul foglio.'
        : res.status === 403
        ? 'Accesso in scrittura negato sul Google Sheet. Verifica i permessi del tuo account Google.'
        : `Impossibile aggiornare il Google Sheet (${res.status}).`);
    throw new GoogleSheetsApiError(res.status, msg);
  }
}

function getConfiguredTabForDay(day: DistributionDay): string | null {
  const cfg: SheetSyncConfig | undefined = db.settings?.sheetSync;
  if (!cfg?.spreadsheetId) return null;
  if (day === 'wednesday') return cfg.wednesdayTabName || null;
  return cfg.fridayTabName || null;
}

function buildPublicState(): DistributionState {
  const sanitizedPledges = db.pledges.map((p: Pledge) => ({
    ...p,
    volunteerName: p.isAnonymous ? 'Volontario Anonimo' : p.volunteerName,
    volunteerId: undefined,
  }));

  const pendingSheetSyncCount = db.pledges.filter((p: Pledge) => p.pendingSheetSync).length;

  return {
    currentDistribution: db.currentDistribution,
    distributions: db.distributions,
    products: db.products,
    pledges: sanitizedPledges,
    settings: db.settings,
    verses: db.verses,
    pendingSheetSyncCount,
  };
}

function applyParsedSheetToDb(
  day: DistributionDay,
  grid: string[][],
  tabName: string
): { pledgeCount: number; productCount: number } {
  const parsed = parseTeamSadaqaSheet(grid, day, db.products);

  // Merge products: update targets & exact sheetNames, keep existing descriptions & custom products
  const updatedProducts: ProductItem[] = [...db.products];
  for (const sheetProd of parsed.products) {
    const idx = updatedProducts.findIndex((p) => p.id === sheetProd.id);
    if (idx !== -1) {
      updatedProducts[idx] = {
        ...updatedProducts[idx],
        name: sheetProd.name,
        sheetName: sheetProd.sheetName || updatedProducts[idx].sheetName,
        targetQuantity:
          sheetProd.targetQuantity > 0
            ? sheetProd.targetQuantity
            : updatedProducts[idx].targetQuantity,
      };
    } else {
      updatedProducts.push(sheetProd);
    }
  }
  db.products = updatedProducts;

  // Preserve userTokens & anonymity for volunteers who created pledges via webapp
  // Match by BOTH exact sheetRowRefs range (supports anonymous pledges!) and volunteerName
  const existingForDay: Pledge[] = db.pledges.filter(
    (p: Pledge) => p.distributionId === day
  );
  const metaByVolunteer = new Map<
    string,
    { userToken?: string; isAnonymous?: boolean; notes?: string }
  >();
  const metaByRange = new Map<
    string,
    { userToken?: string; isAnonymous?: boolean; notes?: string }
  >();

  for (const existing of existingForDay) {
    const meta = {
      userToken: existing.userToken,
      isAnonymous: existing.isAnonymous,
      notes: existing.notes,
    };
    if (existing.sheetRowRefs) {
      for (const ref of existing.sheetRowRefs) {
        if (ref.range && existing.userToken) {
          metaByRange.set(ref.range.toUpperCase(), meta);
        }
      }
    }
    const key = existing.volunteerName.trim().toLowerCase();
    if (existing.userToken && !key.includes('anonim') && !metaByVolunteer.has(key)) {
      metaByVolunteer.set(key, meta);
    }
  }

  const enrichedSheetPledges: Pledge[] = parsed.pledges.map((sp) => {
    let matched: { userToken?: string; isAnonymous?: boolean; notes?: string } | undefined;
    if (sp.sheetRowRefs) {
      for (const ref of sp.sheetRowRefs) {
        const hit = metaByRange.get(ref.range.toUpperCase());
        if (hit) {
          matched = hit;
          break;
        }
      }
    }
    if (!matched && !sp.isAnonymous) {
      matched = metaByVolunteer.get(sp.volunteerName.trim().toLowerCase());
    }
    return {
      ...sp,
      userToken: matched?.userToken || sp.userToken,
      isAnonymous: sp.isAnonymous || (matched?.isAnonymous ?? false),
      notes: matched?.notes || sp.notes,
      pendingSheetSync: false,
    };
  });

  // Keep any local webapp pledges that are explicitly pending sync to Google Sheets
  const pendingLocalPledges = existingForDay.filter((p) => p.pendingSheetSync);

  // Replace only this day's pledges, keep other day's pledges intact
  const otherDayPledges = db.pledges.filter((p: Pledge) => p.distributionId !== day);
  db.pledges = [...otherDayPledges, ...enrichedSheetPledges, ...pendingLocalPledges];

  // Auto-add newly seen volunteers from Sheet into registry for smooth autocomplete
  for (const sp of enrichedSheetPledges) {
    const cleanName = sp.volunteerName.trim();
    if (!cleanName || cleanName.toLowerCase().includes('anonimo')) continue;
    const alreadyExists = db.volunteersRegistry.some((v: VolunteerRegistryEntry) =>
      `${v.firstName} ${v.lastName}`.trim().toLowerCase().includes(cleanName.toLowerCase()) ||
      cleanName.toLowerCase().startsWith(v.firstName.toLowerCase())
    );
    if (!alreadyExists) {
      const parts = cleanName.split(/\s+/);
      db.volunteersRegistry.push({
        id: 'vol-sheet-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        firstName: parts[0] || cleanName,
        lastName: parts.slice(1).join(' ') || '',
        phone: '',
        notes: `Importato dal Google Sheet (${tabName})`,
        createdAt: new Date().toISOString().split('T')[0],
      });
    }
  }

  if (db.settings?.sheetSync) {
    db.settings.sheetSync.lastSyncedAt = new Date().toISOString();
  }
  saveDb(db);

  return {
    pledgeCount: enrichedSheetPledges.length,
    productCount: parsed.products.length,
  };
}

/** Mutates an in-memory copy of the grid so sequential pending writes never collide */
function applyUpdatesToLocalGrid(grid: string[][], refs: SheetCellRef[], updates: SheetValueUpdate[]) {
  for (let i = 0; i < refs.length; i++) {
    const ref = refs[i];
    const upd = updates[i];
    if (!ref || !upd || !upd.values[0]) continue;
    const rowIdx = ref.rowIndex - 1;
    while (grid.length <= rowIdx) {
      grid.push([]);
    }
    const startColMatch = ref.range.match(/^([A-Za-z]+)/);
    const colStart = startColMatch ? columnLettersToIndex(startColMatch[1]) : 0;
    for (let c = 0; c < upd.values[0].length; c++) {
      while (grid[rowIdx].length <= colStart + c) {
        grid[rowIdx].push('');
      }
      grid[rowIdx][colStart + c] = String(upd.values[0][c]);
    }
  }
}

function columnLettersToIndex(letters: string): number {
  let idx = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    idx = idx * 26 + (upper.charCodeAt(i) - 64);
  }
  return idx - 1;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // PUBLIC API ENDPOINTS

  // 1. Get current public state (with automatic throttled live Sheet refresh if configured & link-shared)
  app.get('/api/state', async (req, res) => {
    const cfg: SheetSyncConfig | undefined = db.settings?.sheetSync;
    const now = Date.now();
    if (
      cfg?.spreadsheetId &&
      cfg.autoSyncEnabled !== false &&
      now - lastPublicAutoPullAt >= 4500
    ) {
      lastPublicAutoPullAt = now;
      const requestedDay = req.query.day as DistributionDay | undefined;
      const days: DistributionDay[] =
        requestedDay === 'wednesday' || requestedDay === 'friday'
          ? [requestedDay]
          : ['wednesday', 'friday'];
      try {
        await refreshPublicConfiguredTabs(days);
      } catch {
        // Non-fatal: return latest local state if sheet is private or offline
      }
    }
    res.json(buildPublicState());
  });

  // 2. Safe volunteer suggestions (autocomplete)
  app.get('/api/volunteers-suggest', (req, res) => {
    const q = (req.query.q as string) || '';
    const suggestions = searchVolunteerSuggestions(q, db.volunteersRegistry);
    res.json(suggestions);
  });

  // 3. Create a pledge (local / fallback when volunteer is not signed in to Google)
  app.post('/api/pledge', (req, res) => {
    const { distributionId, volunteerName, isAnonymous, items, notes, userToken, volunteerId } = req.body;

    if (!distributionId || !volunteerName || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Dati incompleti: specifica nome e almeno un prodotto.' });
    }

    const validItems = items.filter((it: any) => Number(it.quantity) > 0 && it.productName?.trim());
    if (validItems.length === 0) {
      return res.status(400).json({ error: 'Inserisci una quantità valida maggiore di zero.' });
    }

    const hasSheetConnected = Boolean(getConfiguredTabForDay(distributionId));

    const newPledge: Pledge = {
      id: 'pledge-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      distributionId,
      volunteerId: volunteerId || undefined,
      volunteerName: volunteerName.trim(),
      isAnonymous: Boolean(isAnonymous),
      notes: notes?.trim() || '',
      createdAt: new Date().toISOString(),
      items: validItems.map((it: any) => ({
        productId: it.productId || 'custom-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        productName: it.productName.trim(),
        quantity: Number(it.quantity),
        unit: it.unit || 'pz',
        isCustom: Boolean(it.isCustom),
      })),
      userToken: userToken || 'token-' + Math.random().toString(36).slice(2, 11),
      source: 'webapp',
      pendingSheetSync: hasSheetConnected,
    };

    if (
      !volunteerId &&
      !db.volunteersRegistry.some((v: VolunteerRegistryEntry) =>
        `${v.firstName} ${v.lastName}`.toLowerCase().includes(volunteerName.toLowerCase())
      )
    ) {
      const parts = volunteerName.trim().split(' ');
      db.volunteersRegistry.push({
        id: 'vol-' + Date.now(),
        firstName: parts[0] || volunteerName.trim(),
        lastName: parts.slice(1).join(' ') || '',
        phone: '',
        notes: 'Aggiunto automaticamente dalla registrazione',
        createdAt: new Date().toISOString().split('T')[0],
      });
    }

    db.pledges.push(newPledge);
    saveDb(db);

    res.json({
      success: true,
      pledge: newPledge,
      message: 'Jazak Allahu Khairan! Il tuo contributo è stato registrato.',
    });
  });

  // 4. Update an existing pledge (volunteer or admin)
  app.put('/api/pledge/:id', (req, res) => {
    const { id } = req.params;
    const { items, notes, isAnonymous, userToken, volunteerName } = req.body;
    const isAdmin = req.headers['x-admin-auth'] === db.adminPassword;

    const index = db.pledges.findIndex((p: Pledge) => p.id === id);
    if (index === -1) {
      return res.status(404).json({ error: 'Impegno non trovato.' });
    }

    const existing = db.pledges[index];

    if (!isAdmin && existing.userToken && existing.userToken !== userToken) {
      return res.status(403).json({ error: 'Non autorizzato a modificare questo contributo.' });
    }

    if (volunteerName) existing.volunteerName = volunteerName.trim();
    if (typeof isAnonymous === 'boolean') existing.isAnonymous = isAnonymous;
    if (typeof notes === 'string') existing.notes = notes.trim();
    if (items && Array.isArray(items)) {
      existing.items = items
        .filter((it: any) => Number(it.quantity) > 0 && it.productName?.trim())
        .map((it: any) => ({
          productId: it.productId,
          productName: it.productName.trim(),
          quantity: Number(it.quantity),
          unit: it.unit || 'pz',
          isCustom: Boolean(it.isCustom),
        }));
    }
    existing.updatedAt = new Date().toISOString();
    if (getConfiguredTabForDay(existing.distributionId)) {
      existing.pendingSheetSync = true;
    }

    db.pledges[index] = existing;
    saveDb(db);

    res.json({ success: true, pledge: existing });
  });

  // 5. Delete a pledge (local)
  app.delete('/api/pledge/:id', (req, res) => {
    const { id } = req.params;
    const userToken = req.query.userToken as string;
    const adminAuth = req.headers['x-admin-auth'];

    const index = db.pledges.findIndex((p: Pledge) => p.id === id);
    if (index === -1) {
      return res.status(404).json({ error: 'Impegno non trovato.' });
    }

    const existing = db.pledges[index];
    const isAdmin = adminAuth === db.adminPassword;

    if (!isAdmin && existing.userToken && existing.userToken !== userToken) {
      return res.status(403).json({ error: 'Non autorizzato a cancellare questo contributo.' });
    }

    db.pledges.splice(index, 1);
    saveDb(db);

    res.json({ success: true, message: 'Contributo rimosso con successo.' });
  });

  // =========================================================================
  // BILATERAL GOOGLE SHEETS SYNC API ENDPOINTS
  // =========================================================================

  // Inspect spreadsheet URL/ID and discover real tab names (never hardcode "Sheet1")
  app.post('/api/sheets/inspect', async (req, res) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        return res.status(401).json({ error: 'Accedi prima con Google per collegare il foglio.' });
      }

      const { spreadsheetUrlOrId } = req.body;
      const spreadsheetId = extractSpreadsheetId(String(spreadsheetUrlOrId || ''));
      if (!spreadsheetId) {
        return res.status(400).json({
          error: 'Link o ID Google Sheet non valido. Incolla l’URL completo del foglio Google.',
        });
      }

      const { title, tabs } = await fetchSpreadsheetMetadata(spreadsheetId, token);
      if (tabs.length === 0) {
        return res.status(400).json({ error: 'Nessun foglio trovato in questo documento.' });
      }

      const detected = detectDistributionTabs(tabs);

      res.json({
        success: true,
        spreadsheetId,
        spreadsheetTitle: title,
        tabs,
        suggestedWednesdayTab: detected.wednesdayTabName || tabs[0],
        suggestedFridayTab: detected.fridayTabName || tabs[0],
      });
    } catch (err: any) {
      const status = err instanceof GoogleSheetsApiError ? err.status : 500;
      res.status(status).json({ error: err?.message || 'Errore durante la lettura del Google Sheet.' });
    }
  });

  // Save or disconnect Google Sheet configuration
  app.post('/api/sheets/config', (req, res) => {
    const {
      disconnect,
      spreadsheetId: rawId,
      spreadsheetTitle,
      wednesdayTabName,
      fridayTabName,
      autoSyncEnabled,
    } = req.body;

    if (disconnect) {
      db.settings.sheetSync = {
        spreadsheetId: '',
        spreadsheetTitle: '',
        wednesdayTabName: '',
        fridayTabName: '',
        autoSyncEnabled: false,
      };
      saveDb(db);
      return res.json({ success: true, state: buildPublicState() });
    }

    const spreadsheetId = extractSpreadsheetId(String(rawId || ''));
    if (!spreadsheetId) {
      return res.status(400).json({ error: 'ID Google Sheet non valido.' });
    }

    db.settings.sheetSync = {
      spreadsheetId,
      spreadsheetTitle: String(spreadsheetTitle || 'Google Sheet Team Sadaqa').slice(0, 140),
      wednesdayTabName: String(wednesdayTabName || '').slice(0, 100),
      fridayTabName: String(fridayTabName || '').slice(0, 100),
      autoSyncEnabled: autoSyncEnabled !== false,
      lastSyncedAt: db.settings.sheetSync?.lastSyncedAt,
    };
    saveDb(db);

    res.json({ success: true, state: buildPublicState() });
  });

  // Pull live data from Google Sheet -> Webapp (authenticated Sheets API primary, link-shared CSV fallback)
  app.post('/api/sheets/pull', async (req, res) => {
    const silent = Boolean(req.body?.silent);
    try {
      const token = extractBearerToken(req);
      const cfg: SheetSyncConfig | undefined = db.settings?.sheetSync;
      const spreadsheetId = extractSpreadsheetId(cfg?.spreadsheetId || '');
      if (!spreadsheetId) {
        if (silent) {
          return res.json({ success: false, state: buildPublicState() });
        }
        return res.status(400).json({ error: 'Nessun Google Sheet configurato.' });
      }

      const requestedDay = req.body?.distributionId as DistributionDay | undefined;
      const daysToSync: DistributionDay[] =
        requestedDay === 'wednesday' || requestedDay === 'friday'
          ? [requestedDay]
          : ['wednesday', 'friday'];

      let totalSynced = 0;
      let syncMode: 'oauth' | 'public' = token ? 'oauth' : 'public';
      let pulledAnyTab = false;
      let tokenExpired = false;

      await withSheetLock(async () => {
        for (const day of daysToSync) {
          const tabName = day === 'wednesday' ? cfg?.wednesdayTabName : cfg?.fridayTabName;
          if (!tabName) continue;

          let grid: string[][] | null = null;
          if (token && !tokenExpired) {
            try {
              grid = await fetchSheetTabGrid(spreadsheetId, tabName, token);
              syncMode = 'oauth';
            } catch (err: any) {
              if (err instanceof GoogleSheetsApiError && err.status === 401) {
                tokenExpired = true;
                // Fallback to public CSV read so live Sheet reading never stalls on expired token
                grid = await fetchPublicSheetTabGrid(spreadsheetId, tabName);
                if (grid) syncMode = 'public';
              } else {
                throw err;
              }
            }
          } else {
            grid = await fetchPublicSheetTabGrid(spreadsheetId, tabName);
            syncMode = 'public';
          }

          if (grid) {
            const result = applyParsedSheetToDb(day, grid, tabName);
            totalSynced += result.pledgeCount;
            pulledAnyTab = true;
          }
        }
      });

      if (!pulledAnyTab) {
        if (silent) {
          return res.json({
            success: false,
            requiresAuth: true,
            tokenExpired,
            state: buildPublicState(),
          });
        }
        return res.status(401).json({
          error: tokenExpired
            ? 'Sessione Google scaduta. Riconnetti il tuo account Google per leggere questo foglio privato.'
            : 'Questo foglio è privato: accedi con Google per leggerlo e sincronizzarlo.',
        });
      }

      lastPublicAutoPullAt = Date.now();
      res.json({
        success: true,
        mode: syncMode,
        tokenExpired,
        syncedPledges: totalSynced,
        state: buildPublicState(),
      });
    } catch (err: any) {
      if (silent) {
        return res.json({ success: false, state: buildPublicState() });
      }
      const status = err instanceof GoogleSheetsApiError ? err.status : 500;
      res.status(status).json({ error: err?.message || 'Errore durante la sincronizzazione dal Google Sheet.' });
    }
  });

  // Push new pledge from Webapp -> Google Sheet (bilateral live write)
  app.post('/api/sheets/push-pledge', async (req, res) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        return res.status(401).json({ error: 'Sessione Google richiesta per aggiornare il foglio.' });
      }

      const { distributionId, volunteerName, isAnonymous, items, notes, userToken, volunteerId } = req.body;
      if (
        (distributionId !== 'wednesday' && distributionId !== 'friday') ||
        !volunteerName?.trim() ||
        !Array.isArray(items) ||
        items.length === 0
      ) {
        return res.status(400).json({ error: 'Dati incompleti per il salvataggio.' });
      }

      const validItems = items
        .filter((it: any) => Number(it.quantity) > 0 && it.productName?.trim())
        .map((it: any) => ({
          productId: it.productId || 'custom-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          productName: it.productName.trim(),
          quantity: Number(it.quantity),
          unit: it.unit || 'pz',
          isCustom: Boolean(it.isCustom),
        }));

      if (validItems.length === 0) {
        return res.status(400).json({ error: 'Inserisci almeno un prodotto con quantità valida.' });
      }

      const cfg: SheetSyncConfig | undefined = db.settings?.sheetSync;
      const spreadsheetId = extractSpreadsheetId(cfg?.spreadsheetId || '');
      const tabName = getConfiguredTabForDay(distributionId);
      if (!spreadsheetId || !tabName) {
        return res.status(400).json({ error: 'Foglio Google non configurato per questa distribuzione.' });
      }

      const result = await withSheetLock(async () => {
        // 1. Read the latest Sheet grid first so we never collide with concurrent Sheet editors
        const latestGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token);

        const { updates, assignedRefs } = buildSheetAppendUpdates(
          latestGrid,
          tabName,
          volunteerName.trim(),
          Boolean(isAnonymous),
          validItems,
          db.products
        );

        // 2. Write exact volunteer cells into Google Sheet
        await batchUpdateSheetCells(spreadsheetId, updates, token);

        // 3. Save locally with userToken so volunteer can edit/delete later
        const resolvedToken = userToken || 'token-' + Math.random().toString(36).slice(2, 11);
        const newPledge: Pledge = {
          id: 'pledge-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
          distributionId,
          volunteerId: volunteerId || undefined,
          volunteerName: volunteerName.trim(),
          isAnonymous: Boolean(isAnonymous),
          notes: notes?.trim() || '',
          createdAt: new Date().toISOString(),
          items: validItems,
          userToken: resolvedToken,
          source: 'webapp',
          pendingSheetSync: false,
          sheetRowRefs: assignedRefs,
        };

        db.pledges.push(newPledge);
        saveDb(db);

        // 4. Re-pull fresh Sheet grid so Sheet formulas (e.g., SUMIF remaining counts) reflect immediately
        const refreshedGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token);
        applyParsedSheetToDb(distributionId, refreshedGrid, tabName);

        return { newPledge, writtenCells: assignedRefs.length };
      });

      res.json({
        success: true,
        pledge: result.newPledge,
        writtenCells: result.writtenCells,
        state: buildPublicState(),
      });
    } catch (err: any) {
      const status = err instanceof GoogleSheetsApiError ? err.status : 500;
      res.status(status).json({ error: err?.message || 'Errore durante la scrittura sul Google Sheet.' });
    }
  });

  // Update pledge bilaterally in Google Sheet + local DB
  app.put('/api/sheets/update-pledge/:id', async (req, res) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        return res.status(401).json({ error: 'Sessione Google richiesta per aggiornare il foglio.' });
      }

      const { id } = req.params;
      const { items, notes, isAnonymous, userToken, volunteerName } = req.body;
      const isAdmin = req.headers['x-admin-auth'] === db.adminPassword;

      const updatedPledge = await withSheetLock(async () => {
        const index = db.pledges.findIndex((p: Pledge) => p.id === id);
        if (index === -1) {
          throw new GoogleSheetsApiError(404, 'Impegno non trovato.');
        }

        const existing: Pledge = db.pledges[index];
        if (!isAdmin && existing.userToken && existing.userToken !== userToken) {
          throw new GoogleSheetsApiError(403, 'Non autorizzato a modificare questo contributo.');
        }

        const cfg: SheetSyncConfig | undefined = db.settings?.sheetSync;
        const spreadsheetId = extractSpreadsheetId(cfg?.spreadsheetId || '');
        const tabName = getConfiguredTabForDay(existing.distributionId);
        if (!spreadsheetId || !tabName) {
          throw new GoogleSheetsApiError(400, 'Foglio Google non configurato per questa distribuzione.');
        }

        // 1. Clear previous Sheet cells for this pledge (if tracked)
        if (existing.sheetRowRefs && existing.sheetRowRefs.length > 0) {
          const clearUpdates = buildSheetClearUpdates(tabName, existing.sheetRowRefs);
          await batchUpdateSheetCells(spreadsheetId, clearUpdates, token);
        }

        const nextIsAnon =
          typeof isAnonymous === 'boolean' ? isAnonymous : existing.isAnonymous;
        const nextName = volunteerName?.trim() || existing.volunteerName;
        const nextItems = Array.isArray(items)
          ? items
              .filter((it: any) => Number(it.quantity) > 0 && it.productName?.trim())
              .map((it: any) => ({
                productId: it.productId,
                productName: it.productName.trim(),
                quantity: Number(it.quantity),
                unit: it.unit || 'pz',
                isCustom: Boolean(it.isCustom),
              }))
          : existing.items;

        // 2. Read fresh grid and append updated cells
        const latestGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token);
        const { updates, assignedRefs } = buildSheetAppendUpdates(
          latestGrid,
          tabName,
          nextName,
          nextIsAnon,
          nextItems,
          db.products
        );
        await batchUpdateSheetCells(spreadsheetId, updates, token);

        existing.volunteerName = nextName;
        existing.isAnonymous = nextIsAnon;
        if (typeof notes === 'string') existing.notes = notes.trim();
        existing.items = nextItems;
        existing.sheetRowRefs = assignedRefs;
        existing.pendingSheetSync = false;
        existing.updatedAt = new Date().toISOString();
        db.pledges[index] = existing;
        saveDb(db);

        // 3. Re-pull fresh Sheet state
        const refreshedGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token);
        applyParsedSheetToDb(existing.distributionId, refreshedGrid, tabName);

        return existing;
      });

      res.json({ success: true, pledge: updatedPledge, state: buildPublicState() });
    } catch (err: any) {
      const status = err instanceof GoogleSheetsApiError ? err.status : 500;
      res.status(status).json({ error: err?.message || 'Errore durante la modifica sul Google Sheet.' });
    }
  });

  // Delete pledge bilaterally from Google Sheet + local DB
  app.delete('/api/sheets/delete-pledge/:id', async (req, res) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        return res.status(401).json({ error: 'Sessione Google richiesta per rimuovere dal foglio.' });
      }

      const { id } = req.params;
      const userToken = req.query.userToken as string;
      const adminAuth = req.headers['x-admin-auth'];

      await withSheetLock(async () => {
        const index = db.pledges.findIndex((p: Pledge) => p.id === id);
        if (index === -1) {
          throw new GoogleSheetsApiError(404, 'Impegno non trovato.');
        }

        const existing: Pledge = db.pledges[index];
        const isAdmin = adminAuth === db.adminPassword;
        if (!isAdmin && existing.userToken && existing.userToken !== userToken) {
          throw new GoogleSheetsApiError(403, 'Non autorizzato a cancellare questo contributo.');
        }

        const cfg: SheetSyncConfig | undefined = db.settings?.sheetSync;
        const spreadsheetId = extractSpreadsheetId(cfg?.spreadsheetId || '');
        const tabName = getConfiguredTabForDay(existing.distributionId);

        if (spreadsheetId && tabName && existing.sheetRowRefs && existing.sheetRowRefs.length > 0) {
          const clearUpdates = buildSheetClearUpdates(tabName, existing.sheetRowRefs);
          await batchUpdateSheetCells(spreadsheetId, clearUpdates, token);
        }

        db.pledges.splice(index, 1);
        saveDb(db);

        if (spreadsheetId && tabName) {
          const refreshedGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token);
          applyParsedSheetToDb(existing.distributionId, refreshedGrid, tabName);
        }
      });

      res.json({ success: true, state: buildPublicState() });
    } catch (err: any) {
      const status = err instanceof GoogleSheetsApiError ? err.status : 500;
      res.status(status).json({ error: err?.message || 'Errore durante la cancellazione dal Google Sheet.' });
    }
  });

  // Push all locally-saved pending pledges to Google Sheet in one batch
  app.post('/api/sheets/push-pending', async (req, res) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        return res.status(401).json({ error: 'Accedi con Google per inviare le adesioni al foglio.' });
      }

      const distributionId = req.body?.distributionId as DistributionDay;
      if (distributionId !== 'wednesday' && distributionId !== 'friday') {
        return res.status(400).json({ error: 'Distribuzione non valida.' });
      }

      const cfg: SheetSyncConfig | undefined = db.settings?.sheetSync;
      const spreadsheetId = extractSpreadsheetId(cfg?.spreadsheetId || '');
      const tabName = getConfiguredTabForDay(distributionId);
      if (!spreadsheetId || !tabName) {
        return res.status(400).json({ error: 'Foglio Google non configurato per questa distribuzione.' });
      }

      const pushedCount = await withSheetLock(async () => {
        const pendingPledges: Pledge[] = db.pledges.filter(
          (p: Pledge) => p.distributionId === distributionId && p.pendingSheetSync
        );

        if (pendingPledges.length === 0) {
          return 0;
        }

        const workingGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token);
        const allUpdates: SheetValueUpdate[] = [];

        for (const pledge of pendingPledges) {
          const { updates, assignedRefs } = buildSheetAppendUpdates(
            workingGrid,
            tabName,
            pledge.volunteerName,
            pledge.isAnonymous,
            pledge.items,
            db.products
          );
          applyUpdatesToLocalGrid(workingGrid, assignedRefs, updates);
          allUpdates.push(...updates);
          pledge.sheetRowRefs = assignedRefs;
          pledge.pendingSheetSync = false;
        }

        await batchUpdateSheetCells(spreadsheetId, allUpdates, token);
        saveDb(db);

        const refreshedGrid = await fetchSheetTabGrid(spreadsheetId, tabName, token);
        applyParsedSheetToDb(distributionId, refreshedGrid, tabName);

        return pendingPledges.length;
      });

      res.json({
        success: true,
        pushedCount,
        state: buildPublicState(),
      });
    } catch (err: any) {
      const status = err instanceof GoogleSheetsApiError ? err.status : 500;
      res.status(status).json({ error: err?.message || 'Errore durante l’invio al Google Sheet.' });
    }
  });

  // =========================================================================
  // ADMIN ENDPOINTS (Protected with password)
  // =========================================================================

  // 6. Admin login
  app.post('/api/admin/login', (req, res) => {
    const { password } = req.body;
    if (password === db.adminPassword) {
      res.json({ success: true, token: db.adminPassword });
    } else {
      res.status(401).json({ error: 'Password non corretta.' });
    }
  });

  const requireAdmin = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const token = req.headers['x-admin-auth'] || req.query.adminToken;
    if (token === db.adminPassword) {
      next();
    } else {
      res.status(401).json({ error: 'Accesso riservato agli amministratori.' });
    }
  };

  // 7. Admin: Get full data
  app.get('/api/admin/data', requireAdmin, (_req, res) => {
    res.json({
      volunteersRegistry: db.volunteersRegistry,
      pledges: db.pledges,
      products: db.products,
      distributions: db.distributions,
      settings: db.settings,
    });
  });

  // 8. Admin: Add/Edit volunteer in private directory
  app.post('/api/admin/volunteers', requireAdmin, (req, res) => {
    const { id, firstName, lastName, phone, notes } = req.body;
    if (!firstName?.trim()) {
      return res.status(400).json({ error: 'Il nome è obbligatorio.' });
    }

    if (id) {
      const idx = db.volunteersRegistry.findIndex((v: VolunteerRegistryEntry) => v.id === id);
      if (idx !== -1) {
        db.volunteersRegistry[idx] = {
          ...db.volunteersRegistry[idx],
          firstName: firstName.trim(),
          lastName: lastName?.trim() || '',
          phone: phone?.trim() || '',
          notes: notes?.trim() || '',
        };
      }
    } else {
      db.volunteersRegistry.unshift({
        id: 'vol-' + Date.now(),
        firstName: firstName.trim(),
        lastName: lastName?.trim() || '',
        phone: phone?.trim() || '',
        notes: notes?.trim() || '',
        createdAt: new Date().toISOString().split('T')[0],
      });
    }

    saveDb(db);
    res.json({ success: true, volunteersRegistry: db.volunteersRegistry });
  });

  // 9. Admin: Batch import volunteers from CSV or tab-separated text
  app.post('/api/admin/volunteers/import', requireAdmin, (req, res) => {
    const { csvContent } = req.body;
    if (!csvContent || typeof csvContent !== 'string') {
      return res.status(400).json({ error: 'Contenuto non valido.' });
    }

    const lines = csvContent.split(/\r?\n/).filter((l) => l.trim().length > 0);
    let importedCount = 0;

    for (const line of lines) {
      if (line.toLowerCase().includes('nome') && line.toLowerCase().includes('telefono')) continue;

      const delimiter = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
      const parts = line.split(delimiter).map((p) => p.replace(/^["']|["']$/g, '').trim());

      if (parts[0]) {
        const firstName = parts[0];
        const lastName = parts[1] || '';
        const phone = parts[2] || '';
        const notes = parts[3] || '';

        db.volunteersRegistry.push({
          id: 'vol-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          firstName,
          lastName,
          phone,
          notes,
          createdAt: new Date().toISOString().split('T')[0],
        });
        importedCount++;
      }
    }

    saveDb(db);
    res.json({ success: true, count: importedCount, volunteersRegistry: db.volunteersRegistry });
  });

  // 10. Admin: Delete volunteer
  app.delete('/api/admin/volunteers/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    db.volunteersRegistry = db.volunteersRegistry.filter((v: VolunteerRegistryEntry) => v.id !== id);
    saveDb(db);
    res.json({ success: true, volunteersRegistry: db.volunteersRegistry });
  });

  // 11. Admin: Update catalog products & targets
  app.post('/api/admin/catalog', requireAdmin, (req, res) => {
    const { products } = req.body;
    if (Array.isArray(products)) {
      db.products = products;
      saveDb(db);
      res.json({ success: true, products: db.products });
    } else {
      res.status(400).json({ error: 'Formato prodotti non valido.' });
    }
  });

  // 12. Admin: Reset distribution (start fresh week)
  app.post('/api/admin/reset-distribution', requireAdmin, (req, res) => {
    const { distributionId } = req.body;
    if (distributionId === 'wednesday' || distributionId === 'friday') {
      db.pledges = db.pledges.filter((p: Pledge) => p.distributionId !== distributionId);
    } else {
      db.pledges = [];
    }
    saveDb(db);
    res.json({ success: true, pledges: db.pledges });
  });

  // 13. Admin: Update settings
  app.post('/api/admin/settings', requireAdmin, (req, res) => {
    const { settings, distributions } = req.body;
    if (settings) db.settings = { ...db.settings, ...settings };
    if (distributions) db.distributions = { ...db.distributions, ...distributions };
    saveDb(db);
    res.json({ success: true, settings: db.settings, distributions: db.distributions });
  });

  // Guarantee JSON-only 404 & error responses for /api/* (never return <!doctype html>)
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API non trovato.' });
  });

  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api/')) {
      return res.status(err?.status || 500).json({
        error: err?.message || 'Errore interno del server.',
      });
    }
    next(err);
  });

  // VITE DEV SERVER OR STATIC PRODUCTION
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Team Sadaqa app running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

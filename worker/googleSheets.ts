import { extractSpreadsheetId, parseCsvToGrid } from '../src/utils/sheetSyncLogic.ts';
import type { SheetValueUpdate } from '../src/utils/sheetSyncLogic.ts';

const GOOGLE_SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

function quoteA1Tab(tabName: string): string {
  return `'${tabName.replace(/'/g, "''")}'`;
}

export class GoogleSheetsApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  token: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ title: string; tabs: string[] }> {
  const safeId = extractSpreadsheetId(spreadsheetId);
  if (!safeId) {
    throw new GoogleSheetsApiError(400, 'ID Google Sheet non valido.');
  }

  const url = `${GOOGLE_SHEETS_API_BASE}/${encodeURIComponent(
    safeId
  )}?fields=properties.title,sheets.properties(sheetId,title)`;

  const res = await fetchImpl(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as any;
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

  const data = (await res.json()) as any;
  const title: string = data?.properties?.title || 'Google Sheet Team Sadaqa';
  const tabs: string[] = Array.isArray(data?.sheets)
    ? data.sheets.map((s: any) => s?.properties?.title).filter(Boolean)
    : [];

  return { title, tabs };
}

export async function fetchSheetTabGrid(
  spreadsheetId: string,
  tabName: string,
  token: string,
  fetchImpl: typeof fetch = fetch
): Promise<string[][]> {
  const safeId = extractSpreadsheetId(spreadsheetId);
  if (!safeId) {
    throw new GoogleSheetsApiError(400, 'ID Google Sheet non valido.');
  }

  const range = `${quoteA1Tab(tabName)}!A1:J100`;
  const url = `${GOOGLE_SHEETS_API_BASE}/${encodeURIComponent(
    safeId
  )}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`;

  const res = await fetchImpl(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as any;
    const msg =
      errBody?.error?.message ||
      (res.status === 401
        ? 'Sessione Google scaduta. Riconnetti il tuo account Google.'
        : `Impossibile leggere il foglio "${tabName}" (${res.status}).`);
    throw new GoogleSheetsApiError(res.status, msg);
  }

  const data = (await res.json()) as any;
  const values: unknown[][] = Array.isArray(data?.values) ? data.values : [];
  return values.map((row) =>
    row.map((cell) => (cell === null || cell === undefined ? '' : String(cell)))
  );
}

/**
 * Read-only fallback for link-shared Google Sheets ("Anyone with the link can view/edit").
 * Strictly validates spreadsheetId and targets only the fixed docs.google.com export endpoint.
 */
export async function fetchPublicSheetTabGrid(
  spreadsheetId: string,
  tabName: string,
  fetchImpl: typeof fetch = fetch
): Promise<string[][] | null> {
  const safeId = extractSpreadsheetId(spreadsheetId);
  if (!safeId || !tabName) return null;

  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
    safeId
  )}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetchImpl(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: { Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.1' },
    });
    if (!res.ok) return null;

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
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

export async function batchUpdateSheetCells(
  spreadsheetId: string,
  updates: SheetValueUpdate[],
  token: string,
  fetchImpl: typeof fetch = fetch
): Promise<void> {
  if (updates.length === 0) return;

  const safeId = extractSpreadsheetId(spreadsheetId);
  if (!safeId) {
    throw new GoogleSheetsApiError(400, 'ID Google Sheet non valido.');
  }

  const url = `${GOOGLE_SHEETS_API_BASE}/${encodeURIComponent(
    safeId
  )}/values:batchUpdate`;

  const res = await fetchImpl(url, {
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
    const errBody = (await res.json().catch(() => ({}))) as any;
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

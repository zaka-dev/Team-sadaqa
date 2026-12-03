import type {
  AppSettings,
  DistributionDay,
  DistributionInfo,
  DistributionState,
  Pledge,
  PledgeItem,
  ProductItem,
  QuranVerse,
  SheetCellRef,
  SheetSyncConfig,
  VolunteerRegistryEntry,
} from '../src/types/index.ts';
import { searchVolunteerSuggestions } from '../src/utils/distributionLogic.ts';
import { extractSpreadsheetId, parseTeamSadaqaSheet } from '../src/utils/sheetSyncLogic.ts';
import {
  constantTimeEqual,
  generateSecureToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from './crypto.ts';
import { SYNTHETIC_SEED_DATA } from './seed.ts';

export type SqlParam = string | number | null;

export interface SqlExecutor {
  exec<T extends Record<string, unknown> = Record<string, unknown>>(
    query: string,
    ...params: SqlParam[]
  ): T[];
  transaction<T>(fn: () => T): T;
}

export type StoredPledgeRow = {
  id: string;
  distribution_id: string;
  volunteer_id: string | null;
  volunteer_name: string;
  is_anonymous: number;
  notes: string;
  created_at: string;
  updated_at: string | null;
  items_json: string;
  owner_token_hash: string | null;
  source: string;
  pending_sheet_sync: number;
  sheet_row_refs_json: string | null;
};

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class SadaqaRepository {
  private readonly sql: SqlExecutor;

  constructor(sql: SqlExecutor) {
    this.sql = sql;
    this.ensureSchemaAndSeed();
  }

  private ensureSchemaAndSeed(): void {
    this.sql.transaction(() => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        )
      `);

      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS distributions (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          full_title TEXT NOT NULL,
          time_meeting TEXT NOT NULL,
          time_departure TEXT NOT NULL,
          deadline TEXT NOT NULL,
          location_meeting TEXT NOT NULL,
          destination TEXT NOT NULL,
          maps_url TEXT NOT NULL,
          is_active INTEGER NOT NULL DEFAULT 1
        )
      `);

      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY,
          sort_order INTEGER NOT NULL DEFAULT 0,
          name TEXT NOT NULL,
          sheet_name TEXT,
          category TEXT NOT NULL,
          target_quantity INTEGER NOT NULL DEFAULT 0,
          unit TEXT NOT NULL DEFAULT 'pz',
          description TEXT,
          is_custom INTEGER NOT NULL DEFAULT 0
        )
      `);

      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS volunteers (
          id TEXT PRIMARY KEY,
          first_name TEXT NOT NULL,
          last_name TEXT NOT NULL DEFAULT '',
          phone TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        )
      `);

      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS pledges (
          id TEXT PRIMARY KEY,
          distribution_id TEXT NOT NULL,
          volunteer_id TEXT,
          volunteer_name TEXT NOT NULL,
          is_anonymous INTEGER NOT NULL DEFAULT 0,
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT,
          items_json TEXT NOT NULL,
          owner_token_hash TEXT,
          source TEXT NOT NULL DEFAULT 'webapp',
          pending_sheet_sync INTEGER NOT NULL DEFAULT 0,
          sheet_row_refs_json TEXT
        )
      `);

      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS verses (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          arabic TEXT NOT NULL,
          translation TEXT NOT NULL,
          reference TEXT NOT NULL,
          surah_number INTEGER NOT NULL,
          ayah_number INTEGER NOT NULL
        )
      `);

      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS admin_sessions (
          token_hash TEXT PRIMARY KEY,
          created_at INTEGER NOT NULL,
          expires_at INTEGER NOT NULL
        )
      `);

      const seeded = this.getMeta('seeded_v1');
      if (!seeded) {
        this.seedSyntheticDataset();
        this.setMeta('seeded_v1', '1');
      }
    });
  }

  private seedSyntheticDataset(): void {
    this.setMeta('current_distribution', SYNTHETIC_SEED_DATA.currentDistribution);
    this.setMeta('settings_json', JSON.stringify(SYNTHETIC_SEED_DATA.settings));

    for (const dist of Object.values(SYNTHETIC_SEED_DATA.distributions)) {
      this.sql.exec(
        `INSERT OR REPLACE INTO distributions
          (id, name, full_title, time_meeting, time_departure, deadline, location_meeting, destination, maps_url, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        dist.id,
        dist.name,
        dist.fullTitle,
        dist.timeMeeting,
        dist.timeDeparture,
        dist.deadline,
        dist.locationMeeting,
        dist.destination,
        dist.mapsUrl,
        dist.isActive ? 1 : 0
      );
    }

    SYNTHETIC_SEED_DATA.products.forEach((p, idx) => {
      this.sql.exec(
        `INSERT OR REPLACE INTO products
          (id, sort_order, name, sheet_name, category, target_quantity, unit, description, is_custom)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        p.id,
        idx,
        p.name,
        p.sheetName ?? null,
        p.category,
        p.targetQuantity,
        p.unit,
        p.description ?? null,
        p.isCustom ? 1 : 0
      );
    });

    for (const v of SYNTHETIC_SEED_DATA.volunteersRegistry) {
      this.sql.exec(
        `INSERT OR REPLACE INTO volunteers (id, first_name, last_name, phone, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        v.id,
        v.firstName,
        v.lastName,
        v.phone,
        v.notes ?? '',
        v.createdAt
      );
    }

    for (const p of SYNTHETIC_SEED_DATA.pledges) {
      this.sql.exec(
        `INSERT OR REPLACE INTO pledges
          (id, distribution_id, volunteer_id, volunteer_name, is_anonymous, notes, created_at, updated_at, items_json, owner_token_hash, source, pending_sheet_sync, sheet_row_refs_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        p.id,
        p.distributionId,
        p.volunteerId ?? null,
        p.volunteerName,
        p.isAnonymous ? 1 : 0,
        p.notes ?? '',
        p.createdAt,
        p.updatedAt ?? null,
        JSON.stringify(p.items),
        null,
        p.source ?? 'webapp',
        p.pendingSheetSync ? 1 : 0,
        p.sheetRowRefs ? JSON.stringify(p.sheetRowRefs) : null
      );
    }

    this.sql.exec('DELETE FROM verses');
    for (const v of SYNTHETIC_SEED_DATA.verses) {
      this.sql.exec(
        `INSERT INTO verses (arabic, translation, reference, surah_number, ayah_number)
         VALUES (?, ?, ?, ?, ?)`,
        v.arabic,
        v.translation,
        v.reference,
        v.surahNumber,
        v.ayahNumber
      );
    }
  }

  getMeta(key: string): string | null {
    const rows = this.sql.exec<{ value: string }>('SELECT value FROM meta WHERE key = ?', key);
    return rows.length > 0 ? String(rows[0].value) : null;
  }

  setMeta(key: string, value: string): void {
    this.sql.exec(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key,
      value
    );
  }

  getLastPublicPullAt(): number {
    const raw = this.getMeta('last_public_pull_at');
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  }

  setLastPublicPullAt(timestampMs: number): void {
    this.setMeta('last_public_pull_at', String(timestampMs));
  }

  getDistributions(): Record<DistributionDay, DistributionInfo> {
    const rows = this.sql.exec<{
      id: string;
      name: string;
      full_title: string;
      time_meeting: string;
      time_departure: string;
      deadline: string;
      location_meeting: string;
      destination: string;
      maps_url: string;
      is_active: number;
    }>('SELECT * FROM distributions');

    const map: Record<DistributionDay, DistributionInfo> = {
      wednesday: { ...SYNTHETIC_SEED_DATA.distributions.wednesday },
      friday: { ...SYNTHETIC_SEED_DATA.distributions.friday },
    };

    for (const row of rows) {
      if (row.id === 'wednesday' || row.id === 'friday') {
        map[row.id] = {
          id: row.id,
          name: row.name,
          fullTitle: row.full_title,
          timeMeeting: row.time_meeting,
          timeDeparture: row.time_departure,
          deadline: row.deadline,
          locationMeeting: row.location_meeting,
          destination: row.destination,
          mapsUrl: row.maps_url,
          isActive: Boolean(row.is_active),
        };
      }
    }

    return map;
  }

  getProducts(): ProductItem[] {
    const rows = this.sql.exec<{
      id: string;
      sort_order: number;
      name: string;
      sheet_name: string | null;
      category: string;
      target_quantity: number;
      unit: string;
      description: string | null;
      is_custom: number;
    }>('SELECT * FROM products ORDER BY sort_order ASC, id ASC');

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      sheetName: row.sheet_name ?? undefined,
      category: row.category === 'essential' ? 'essential' : 'other',
      targetQuantity: Number(row.target_quantity) || 0,
      unit: row.unit || 'pz',
      description: row.description ?? undefined,
      isCustom: row.is_custom ? true : undefined,
    }));
  }

  getVolunteers(): VolunteerRegistryEntry[] {
    const rows = this.sql.exec<{
      id: string;
      first_name: string;
      last_name: string;
      phone: string;
      notes: string;
      created_at: string;
    }>('SELECT * FROM volunteers ORDER BY created_at DESC, first_name ASC');

    return rows.map((row) => ({
      id: row.id,
      firstName: row.first_name,
      lastName: row.last_name,
      phone: row.phone,
      notes: row.notes,
      createdAt: row.created_at,
    }));
  }

  getVerses(): QuranVerse[] {
    const rows = this.sql.exec<{
      arabic: string;
      translation: string;
      reference: string;
      surah_number: number;
      ayah_number: number;
    }>('SELECT arabic, translation, reference, surah_number, ayah_number FROM verses ORDER BY id ASC');

    if (rows.length === 0) return SYNTHETIC_SEED_DATA.verses;

    return rows.map((r) => ({
      arabic: r.arabic,
      translation: r.translation,
      reference: r.reference,
      surahNumber: Number(r.surah_number),
      ayahNumber: Number(r.ayah_number),
    }));
  }

  getSettings(): AppSettings {
    const raw = this.getMeta('settings_json');
    const parsed = safeJsonParse<Partial<AppSettings>>(raw, {});
    return {
      whatsappPhone: parsed.whatsappPhone ?? SYNTHETIC_SEED_DATA.settings.whatsappPhone,
      videoGuideUrl: parsed.videoGuideUrl ?? SYNTHETIC_SEED_DATA.settings.videoGuideUrl,
      coordinatorName: parsed.coordinatorName ?? SYNTHETIC_SEED_DATA.settings.coordinatorName,
      noticeBanner: parsed.noticeBanner ?? SYNTHETIC_SEED_DATA.settings.noticeBanner,
      sheetSync: {
        spreadsheetId: parsed.sheetSync?.spreadsheetId ?? '',
        spreadsheetTitle: parsed.sheetSync?.spreadsheetTitle ?? '',
        wednesdayTabName: parsed.sheetSync?.wednesdayTabName ?? '',
        fridayTabName: parsed.sheetSync?.fridayTabName ?? '',
        autoSyncEnabled: parsed.sheetSync?.autoSyncEnabled !== false,
        lastSyncedAt: parsed.sheetSync?.lastSyncedAt,
        lastSyncDirection: parsed.sheetSync?.lastSyncDirection,
      },
    };
  }

  saveSettings(settings: AppSettings): void {
    this.setMeta('settings_json', JSON.stringify(settings));
  }

  getConfiguredTabForDay(day: DistributionDay): string | null {
    const cfg = this.getSettings().sheetSync;
    if (!cfg?.spreadsheetId) return null;
    return day === 'wednesday' ? cfg.wednesdayTabName || null : cfg.fridayTabName || null;
  }

  private rowToPledge(row: StoredPledgeRow, includePrivateFields: boolean): Pledge {
    const isAnonymous = Boolean(row.is_anonymous);
    const items = safeJsonParse<PledgeItem[]>(row.items_json, []);
    const sheetRowRefs = safeJsonParse<SheetCellRef[] | undefined>(
      row.sheet_row_refs_json,
      undefined
    );

    const pledge: Pledge = {
      id: row.id,
      distributionId: row.distribution_id === 'wednesday' ? 'wednesday' : 'friday',
      volunteerName: !includePrivateFields && isAnonymous ? 'Volontario Anonimo' : row.volunteer_name,
      isAnonymous,
      notes: row.notes || '',
      createdAt: row.created_at,
      updatedAt: row.updated_at ?? undefined,
      items,
      source: row.source === 'sheet' ? 'sheet' : 'webapp',
      pendingSheetSync: Boolean(row.pending_sheet_sync),
      sheetRowRefs,
    };

    if (includePrivateFields && row.volunteer_id) {
      pledge.volunteerId = row.volunteer_id;
    }

    // NEVER attach userToken or ownerTokenHash to public OR admin listings
    return pledge;
  }

  getPledgeRowById(id: string): StoredPledgeRow | null {
    const rows = this.sql.exec<StoredPledgeRow>('SELECT * FROM pledges WHERE id = ?', id);
    return rows.length > 0 ? rows[0] : null;
  }

  getAllPledges(includePrivateFields: boolean): Pledge[] {
    const rows = this.sql.exec<StoredPledgeRow>(
      'SELECT * FROM pledges ORDER BY created_at ASC, id ASC'
    );
    return rows.map((r) => this.rowToPledge(r, includePrivateFields));
  }

  getPendingPledgesForDay(day: DistributionDay): StoredPledgeRow[] {
    return this.sql.exec<StoredPledgeRow>(
      'SELECT * FROM pledges WHERE distribution_id = ? AND pending_sheet_sync = 1 ORDER BY created_at ASC',
      day
    );
  }

  /**
   * Public state strictly strips owner tokens, volunteerIds, volunteer phone registry,
   * and masks anonymous volunteer names.
   */
  getPublicState(): DistributionState {
    const currentDist = this.getMeta('current_distribution');
    const pledges = this.getAllPledges(false);
    const pendingSheetSyncCount = pledges.filter((p) => p.pendingSheetSync).length;

    return {
      currentDistribution: currentDist === 'wednesday' ? 'wednesday' : 'friday',
      distributions: this.getDistributions(),
      products: this.getProducts(),
      pledges,
      settings: this.getSettings(),
      verses: this.getVerses(),
      pendingSheetSyncCount,
    };
  }

  getAdminData() {
    return {
      volunteersRegistry: this.getVolunteers(),
      pledges: this.getAllPledges(true),
      products: this.getProducts(),
      distributions: this.getDistributions(),
      settings: this.getSettings(),
    };
  }

  suggestVolunteers(query: string): { id: string; displayName: string }[] {
    return searchVolunteerSuggestions(query, this.getVolunteers());
  }

  async createPledge(input: {
    distributionId: DistributionDay;
    volunteerId?: string;
    volunteerName: string;
    isAnonymous: boolean;
    notes?: string;
    items: PledgeItem[];
    source?: 'webapp' | 'sheet';
    pendingSheetSync?: boolean;
    sheetRowRefs?: SheetCellRef[];
    providedOwnerToken?: string;
  }): Promise<{ pledge: Pledge; ownerToken: string }> {
    const ownerToken =
      input.providedOwnerToken && input.providedOwnerToken.trim().length >= 16
        ? input.providedOwnerToken.trim()
        : generateSecureToken(24);
    const ownerTokenHash = await sha256Hex(ownerToken);

    const id = `pledge-${Date.now()}-${generateSecureToken(6)}`;
    const createdAt = new Date().toISOString();
    const cleanName = input.volunteerName.trim();
    const pending =
      input.pendingSheetSync !== undefined
        ? input.pendingSheetSync
        : Boolean(this.getConfiguredTabForDay(input.distributionId));

    this.sql.transaction(() => {
      this.sql.exec(
        `INSERT INTO pledges
          (id, distribution_id, volunteer_id, volunteer_name, is_anonymous, notes, created_at, updated_at, items_json, owner_token_hash, source, pending_sheet_sync, sheet_row_refs_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        input.distributionId,
        input.volunteerId ?? null,
        cleanName,
        input.isAnonymous ? 1 : 0,
        input.notes?.trim() || '',
        createdAt,
        null,
        JSON.stringify(input.items),
        ownerTokenHash,
        input.source ?? 'webapp',
        pending ? 1 : 0,
        input.sheetRowRefs ? JSON.stringify(input.sheetRowRefs) : null
      );

      this.maybeAddVolunteerToRegistry(cleanName, input.volunteerId, 'Aggiunto automaticamente dalla registrazione');
    });

    const savedRow = this.getPledgeRowById(id)!;
    return {
      pledge: this.rowToPledge(savedRow, false),
      ownerToken,
    };
  }

  private maybeAddVolunteerToRegistry(
    volunteerName: string,
    volunteerId: string | undefined,
    notesText: string
  ): void {
    const clean = volunteerName.trim();
    if (!clean || volunteerId) return;
    const lower = clean.toLowerCase();
    if (lower.includes('anonim') || lower.includes('dal foglio')) return;

    const existing = this.getVolunteers();
    const exists = existing.some(
      (v) =>
        `${v.firstName} ${v.lastName}`.trim().toLowerCase().includes(lower) ||
        (v.firstName && lower.startsWith(v.firstName.toLowerCase() + ' '))
    );
    if (exists) return;

    const parts = clean.split(/\s+/);
    const volId = `vol-${Date.now()}-${generateSecureToken(4)}`;
    this.sql.exec(
      `INSERT INTO volunteers (id, first_name, last_name, phone, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      volId,
      parts[0] || clean,
      parts.slice(1).join(' '),
      '',
      notesText,
      new Date().toISOString().split('T')[0]
    );
  }

  /**
   * Server-side ownership check: callers MUST either have a valid admin session
   * OR present the exact secret ownerToken matching the stored SHA-256 hash.
   */
  async verifyPledgeOwnership(
    row: StoredPledgeRow,
    callerToken: string | null | undefined,
    isAdmin: boolean
  ): Promise<boolean> {
    if (isAdmin) return true;
    if (!row.owner_token_hash || !callerToken || !callerToken.trim()) {
      return false;
    }
    const callerHash = await sha256Hex(callerToken.trim());
    return constantTimeEqual(callerHash, row.owner_token_hash);
  }

  updatePledgeRow(
    id: string,
    patch: {
      volunteerName?: string;
      isAnonymous?: boolean;
      notes?: string;
      items?: PledgeItem[];
      sheetRowRefs?: SheetCellRef[];
      pendingSheetSync?: boolean;
    }
  ): Pledge | null {
    const existing = this.getPledgeRowById(id);
    if (!existing) return null;

    const nextName = patch.volunteerName?.trim() || existing.volunteer_name;
    const nextAnon =
      typeof patch.isAnonymous === 'boolean' ? (patch.isAnonymous ? 1 : 0) : existing.is_anonymous;
    const nextNotes = typeof patch.notes === 'string' ? patch.notes.trim() : existing.notes;
    const nextItemsJson = patch.items ? JSON.stringify(patch.items) : existing.items_json;
    const nextRefsJson =
      patch.sheetRowRefs !== undefined
        ? JSON.stringify(patch.sheetRowRefs)
        : existing.sheet_row_refs_json;
    const nextPending =
      typeof patch.pendingSheetSync === 'boolean'
        ? patch.pendingSheetSync
          ? 1
          : 0
        : existing.pending_sheet_sync;
    const updatedAt = new Date().toISOString();

    this.sql.exec(
      `UPDATE pledges
       SET volunteer_name = ?, is_anonymous = ?, notes = ?, items_json = ?,
           sheet_row_refs_json = ?, pending_sheet_sync = ?, updated_at = ?
       WHERE id = ?`,
      nextName,
      nextAnon,
      nextNotes,
      nextItemsJson,
      nextRefsJson,
      nextPending,
      updatedAt,
      id
    );

    const updated = this.getPledgeRowById(id);
    return updated ? this.rowToPledge(updated, false) : null;
  }

  deletePledgeRow(id: string): boolean {
    const existing = this.getPledgeRowById(id);
    if (!existing) return false;
    this.sql.exec('DELETE FROM pledges WHERE id = ?', id);
    return true;
  }

  markPledgeSynced(id: string, assignedRefs: SheetCellRef[]): void {
    this.sql.exec(
      'UPDATE pledges SET pending_sheet_sync = 0, sheet_row_refs_json = ?, updated_at = ? WHERE id = ?',
      JSON.stringify(assignedRefs),
      new Date().toISOString(),
      id
    );
  }

  /**
   * Transactionally applies parsed Google Sheet data into SQLite while preserving
   * pledge ownership hashes (owner_token_hash), anonymity flags, and local pending pledges.
   */
  applyParsedSheet(
    day: DistributionDay,
    grid: string[][],
    tabName: string
  ): { pledgeCount: number; productCount: number } {
    const existingProducts = this.getProducts();
    const parsed = parseTeamSadaqaSheet(grid, day, existingProducts);

    this.sql.transaction(() => {
      // 1. Merge products preserving existing descriptions & sort order
      const mergedProducts: ProductItem[] = [...existingProducts];
      for (const sheetProd of parsed.products) {
        const idx = mergedProducts.findIndex((p) => p.id === sheetProd.id);
        if (idx !== -1) {
          mergedProducts[idx] = {
            ...mergedProducts[idx],
            name: sheetProd.name,
            sheetName: sheetProd.sheetName || mergedProducts[idx].sheetName,
            targetQuantity:
              sheetProd.targetQuantity > 0
                ? sheetProd.targetQuantity
                : mergedProducts[idx].targetQuantity,
          };
        } else {
          mergedProducts.push(sheetProd);
        }
      }
      this.replaceCatalog(mergedProducts);

      // 2. Capture existing ownership hashes & metadata for this distribution day
      const existingRows = this.sql.exec<StoredPledgeRow>(
        'SELECT * FROM pledges WHERE distribution_id = ?',
        day
      );

      const metaByRange = new Map<
        string,
        { ownerTokenHash: string | null; isAnonymous: boolean; notes: string }
      >();
      const metaByVolunteer = new Map<
        string,
        { ownerTokenHash: string | null; isAnonymous: boolean; notes: string }
      >();

      for (const row of existingRows) {
        const meta = {
          ownerTokenHash: row.owner_token_hash,
          isAnonymous: Boolean(row.is_anonymous),
          notes: row.notes || '',
        };
        const refs = safeJsonParse<SheetCellRef[]>(row.sheet_row_refs_json, []);
        for (const ref of refs) {
          if (ref.range && row.owner_token_hash) {
            metaByRange.set(ref.range.toUpperCase(), meta);
          }
        }
        const key = row.volunteer_name.trim().toLowerCase();
        if (row.owner_token_hash && !key.includes('anonim') && !metaByVolunteer.has(key)) {
          metaByVolunteer.set(key, meta);
        }
      }

      // 3. Delete non-pending pledges for this day and insert fresh parsed Sheet pledges
      this.sql.exec(
        'DELETE FROM pledges WHERE distribution_id = ? AND pending_sheet_sync = 0',
        day
      );

      for (const sp of parsed.pledges) {
        let matched:
          | { ownerTokenHash: string | null; isAnonymous: boolean; notes: string }
          | undefined;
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

        this.sql.exec(
          `INSERT OR REPLACE INTO pledges
            (id, distribution_id, volunteer_id, volunteer_name, is_anonymous, notes, created_at, updated_at, items_json, owner_token_hash, source, pending_sheet_sync, sheet_row_refs_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          sp.id,
          day,
          null,
          sp.volunteerName,
          sp.isAnonymous || (matched?.isAnonymous ?? false) ? 1 : 0,
          matched?.notes || sp.notes || '',
          sp.createdAt,
          null,
          JSON.stringify(sp.items),
          matched?.ownerTokenHash ?? null,
          'sheet',
          0,
          sp.sheetRowRefs ? JSON.stringify(sp.sheetRowRefs) : null
        );

        this.maybeAddVolunteerToRegistry(
          sp.volunteerName,
          undefined,
          `Importato dal Google Sheet (${tabName})`
        );
      }

      // 4. Update lastSyncedAt
      const settings = this.getSettings();
      if (settings.sheetSync) {
        settings.sheetSync.lastSyncedAt = new Date().toISOString();
        this.saveSettings(settings);
      }
    });

    return {
      pledgeCount: parsed.pledges.length,
      productCount: parsed.products.length,
    };
  }

  // --- ADMIN CRUD METHODS ---

  upsertVolunteer(input: {
    id?: string;
    firstName: string;
    lastName?: string;
    phone?: string;
    notes?: string;
  }): VolunteerRegistryEntry[] {
    const firstName = input.firstName.trim();
    const lastName = input.lastName?.trim() || '';
    const phone = input.phone?.trim() || '';
    const notes = input.notes?.trim() || '';

    if (input.id) {
      this.sql.exec(
        `UPDATE volunteers SET first_name = ?, last_name = ?, phone = ?, notes = ? WHERE id = ?`,
        firstName,
        lastName,
        phone,
        notes,
        input.id
      );
    } else {
      const id = `vol-${Date.now()}-${generateSecureToken(4)}`;
      this.sql.exec(
        `INSERT INTO volunteers (id, first_name, last_name, phone, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        id,
        firstName,
        lastName,
        phone,
        notes,
        new Date().toISOString().split('T')[0]
      );
    }
    return this.getVolunteers();
  }

  importVolunteersCsv(csvContent: string): { count: number; volunteersRegistry: VolunteerRegistryEntry[] } {
    const lines = csvContent.split(/\r?\n/).filter((l) => l.trim().length > 0);
    let importedCount = 0;

    this.sql.transaction(() => {
      for (const line of lines) {
        if (line.toLowerCase().includes('nome') && line.toLowerCase().includes('telefono')) continue;
        const delimiter = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
        const parts = line.split(delimiter).map((p) => p.replace(/^["']|["']$/g, '').trim());
        if (parts[0]) {
          const id = `vol-${Date.now()}-${generateSecureToken(4)}`;
          this.sql.exec(
            `INSERT INTO volunteers (id, first_name, last_name, phone, notes, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            id,
            parts[0],
            parts[1] || '',
            parts[2] || '',
            parts[3] || '',
            new Date().toISOString().split('T')[0]
          );
          importedCount++;
        }
      }
    });

    return { count: importedCount, volunteersRegistry: this.getVolunteers() };
  }

  deleteVolunteer(id: string): VolunteerRegistryEntry[] {
    this.sql.exec('DELETE FROM volunteers WHERE id = ?', id);
    return this.getVolunteers();
  }

  replaceCatalog(products: ProductItem[]): ProductItem[] {
    this.sql.transaction(() => {
      this.sql.exec('DELETE FROM products');
      products.forEach((p, idx) => {
        this.sql.exec(
          `INSERT INTO products
            (id, sort_order, name, sheet_name, category, target_quantity, unit, description, is_custom)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          String(p.id),
          idx,
          String(p.name || '').trim(),
          p.sheetName ?? null,
          p.category === 'essential' ? 'essential' : 'other',
          Math.max(0, Number(p.targetQuantity) || 0),
          String(p.unit || 'pz').trim(),
          p.description ?? null,
          p.isCustom ? 1 : 0
        );
      });
    });
    return this.getProducts();
  }

  resetDistribution(distributionId?: DistributionDay): Pledge[] {
    if (distributionId === 'wednesday' || distributionId === 'friday') {
      this.sql.exec('DELETE FROM pledges WHERE distribution_id = ?', distributionId);
    } else {
      this.sql.exec('DELETE FROM pledges');
    }
    return this.getAllPledges(true);
  }

  updateSettingsAndDistributions(
    settingsPatch?: Partial<AppSettings>,
    distributionsPatch?: Partial<Record<DistributionDay, DistributionInfo>>
  ) {
    this.sql.transaction(() => {
      if (settingsPatch) {
        const current = this.getSettings();
        this.saveSettings({
          ...current,
          ...settingsPatch,
          sheetSync: settingsPatch.sheetSync
            ? { ...current.sheetSync, ...settingsPatch.sheetSync } as SheetSyncConfig
            : current.sheetSync,
        });
      }

      if (distributionsPatch) {
        const currentDists = this.getDistributions();
        for (const day of ['wednesday', 'friday'] as const) {
          const patch = distributionsPatch[day];
          if (!patch) continue;
          const merged = { ...currentDists[day], ...patch, id: day };
          this.sql.exec(
            `INSERT OR REPLACE INTO distributions
              (id, name, full_title, time_meeting, time_departure, deadline, location_meeting, destination, maps_url, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            merged.id,
            merged.name,
            merged.fullTitle,
            merged.timeMeeting,
            merged.timeDeparture,
            merged.deadline,
            merged.locationMeeting,
            merged.destination,
            merged.mapsUrl,
            merged.isActive ? 1 : 0
          );
        }
      }
    });

    return {
      settings: this.getSettings(),
      distributions: this.getDistributions(),
    };
  }

  updateSheetSyncConfig(input: {
    disconnect?: boolean;
    spreadsheetId?: string;
    spreadsheetTitle?: string;
    wednesdayTabName?: string;
    fridayTabName?: string;
    autoSyncEnabled?: boolean;
  }): { ok: true; state: DistributionState } | { ok: false; error: string } {
    const settings = this.getSettings();

    if (input.disconnect) {
      settings.sheetSync = {
        spreadsheetId: '',
        spreadsheetTitle: '',
        wednesdayTabName: '',
        fridayTabName: '',
        autoSyncEnabled: false,
      };
      this.saveSettings(settings);
      return { ok: true, state: this.getPublicState() };
    }

    const spreadsheetId = extractSpreadsheetId(String(input.spreadsheetId || ''));
    if (!spreadsheetId) {
      return { ok: false, error: 'ID Google Sheet non valido.' };
    }

    settings.sheetSync = {
      spreadsheetId,
      spreadsheetTitle: String(input.spreadsheetTitle || 'Google Sheet Team Sadaqa').slice(0, 140),
      wednesdayTabName: String(input.wednesdayTabName || '').slice(0, 100),
      fridayTabName: String(input.fridayTabName || '').slice(0, 100),
      autoSyncEnabled: input.autoSyncEnabled !== false,
      lastSyncedAt: settings.sheetSync?.lastSyncedAt,
    };
    this.saveSettings(settings);
    return { ok: true, state: this.getPublicState() };
  }

  /**
   * Secure migration import of a legacy sadaqa-db.json snapshot.
   * Explicitly IGNORES any plaintext adminPassword field and hashes any legacy userToken values.
   */
  async importSnapshot(snapshot: Record<string, any>): Promise<{
    volunteersImported: number;
    productsImported: number;
    pledgesImported: number;
  }> {
    const pledgesRaw = Array.isArray(snapshot.pledges) ? snapshot.pledges : [];
    const hashedPledges = await Promise.all(
      pledgesRaw.map(async (p: any) => ({
        ...p,
        ownerTokenHash:
          typeof p.userToken === 'string' && p.userToken.trim()
            ? await sha256Hex(p.userToken.trim())
            : null,
      }))
    );

    let volunteersImported = 0;
    let productsImported = 0;
    let pledgesImported = 0;

    this.sql.transaction(() => {
      if (snapshot.currentDistribution === 'wednesday' || snapshot.currentDistribution === 'friday') {
        this.setMeta('current_distribution', snapshot.currentDistribution);
      }

      if (snapshot.distributions && typeof snapshot.distributions === 'object') {
        this.updateSettingsAndDistributions(undefined, snapshot.distributions);
      }

      if (Array.isArray(snapshot.products) && snapshot.products.length > 0) {
        this.replaceCatalog(snapshot.products);
        productsImported = snapshot.products.length;
      }

      if (Array.isArray(snapshot.volunteersRegistry)) {
        this.sql.exec('DELETE FROM volunteers');
        for (const v of snapshot.volunteersRegistry) {
          if (!v || !v.firstName) continue;
          this.sql.exec(
            `INSERT OR REPLACE INTO volunteers (id, first_name, last_name, phone, notes, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            String(v.id || `vol-${Date.now()}-${generateSecureToken(4)}`),
            String(v.firstName).trim(),
            String(v.lastName || '').trim(),
            String(v.phone || '').trim(),
            String(v.notes || '').trim(),
            String(v.createdAt || new Date().toISOString().split('T')[0])
          );
          volunteersImported++;
        }
      }

      if (Array.isArray(snapshot.pledges)) {
        this.sql.exec('DELETE FROM pledges');
        for (const p of hashedPledges) {
          if (!p || !p.volunteerName || !Array.isArray(p.items)) continue;
          const dist: DistributionDay = p.distributionId === 'wednesday' ? 'wednesday' : 'friday';
          this.sql.exec(
            `INSERT OR REPLACE INTO pledges
              (id, distribution_id, volunteer_id, volunteer_name, is_anonymous, notes, created_at, updated_at, items_json, owner_token_hash, source, pending_sheet_sync, sheet_row_refs_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            String(p.id || `pledge-${Date.now()}-${generateSecureToken(5)}`),
            dist,
            p.volunteerId ? String(p.volunteerId) : null,
            String(p.volunteerName).trim(),
            p.isAnonymous ? 1 : 0,
            String(p.notes || '').trim(),
            String(p.createdAt || new Date().toISOString()),
            p.updatedAt ? String(p.updatedAt) : null,
            JSON.stringify(p.items),
            p.ownerTokenHash,
            p.source === 'sheet' ? 'sheet' : 'webapp',
            p.pendingSheetSync ? 1 : 0,
            Array.isArray(p.sheetRowRefs) ? JSON.stringify(p.sheetRowRefs) : null
          );
          pledgesImported++;
        }
      }

      if (snapshot.settings && typeof snapshot.settings === 'object') {
        const current = this.getSettings();
        const incoming = snapshot.settings;
        this.saveSettings({
          whatsappPhone: incoming.whatsappPhone ?? current.whatsappPhone,
          videoGuideUrl: incoming.videoGuideUrl ?? current.videoGuideUrl,
          coordinatorName: incoming.coordinatorName ?? current.coordinatorName,
          noticeBanner: incoming.noticeBanner ?? current.noticeBanner,
          sheetSync: incoming.sheetSync
            ? {
                spreadsheetId: extractSpreadsheetId(String(incoming.sheetSync.spreadsheetId || '')) || '',
                spreadsheetTitle: String(incoming.sheetSync.spreadsheetTitle || '').slice(0, 140),
                wednesdayTabName: String(incoming.sheetSync.wednesdayTabName || '').slice(0, 100),
                fridayTabName: String(incoming.sheetSync.fridayTabName || '').slice(0, 100),
                autoSyncEnabled: incoming.sheetSync.autoSyncEnabled !== false,
                lastSyncedAt: incoming.sheetSync.lastSyncedAt,
              }
            : current.sheetSync,
        });
      }

      if (Array.isArray(snapshot.verses) && snapshot.verses.length > 0) {
        this.sql.exec('DELETE FROM verses');
        for (const v of snapshot.verses) {
          if (!v?.arabic || !v?.translation) continue;
          this.sql.exec(
            `INSERT INTO verses (arabic, translation, reference, surah_number, ayah_number)
             VALUES (?, ?, ?, ?, ?)`,
            String(v.arabic),
            String(v.translation),
            String(v.reference || ''),
            Number(v.surahNumber) || 1,
            Number(v.ayahNumber) || 1
          );
        }
      }
    });

    return { volunteersImported, productsImported, pledgesImported };
  }

  // --- ADMIN AUTHENTICATION & SESSIONS ---

  getAdminAuthMode(envAdminPassword?: string): {
    configured: boolean;
    envConfigured: boolean;
    setupRequired: boolean;
  } {
    const envConfigured = Boolean(envAdminPassword && envAdminPassword.trim().length > 0);
    const hasClaimedHash = Boolean(this.getMeta('admin_password_hash'));
    const configured = envConfigured || hasClaimedHash;
    return {
      configured,
      envConfigured,
      setupRequired: !configured,
    };
  }

  async claimInitialAdminPassword(
    password: string,
    envAdminPassword?: string
  ): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    const status = this.getAdminAuthMode(envAdminPassword);
    if (status.configured) {
      return {
        ok: false,
        status: 403,
        error: 'La password amministratore è già stata configurata.',
      };
    }

    const trimmed = password.trim();
    if (trimmed.length < 8) {
      return {
        ok: false,
        status: 400,
        error: 'La password amministratore deve avere almeno 8 caratteri.',
      };
    }

    const encodedHash = await hashPassword(trimmed);
    this.sql.transaction(() => {
      // Atomic double-check inside transaction
      if (this.getMeta('admin_password_hash')) {
        throw new Error('ALREADY_CLAIMED');
      }
      this.setMeta('admin_password_hash', encodedHash);
    });

    return { ok: true };
  }

  async verifyAdminCredentials(password: string, envAdminPassword?: string): Promise<boolean> {
    if (!password) return false;

    // Server secret ADMIN_PASSWORD always takes precedence when configured
    if (envAdminPassword && envAdminPassword.trim().length > 0) {
      return constantTimeEqual(password, envAdminPassword);
    }

    const storedHash = this.getMeta('admin_password_hash');
    if (!storedHash) return false;
    return verifyPassword(password, storedHash);
  }

  async createAdminSession(): Promise<{ token: string; expiresAt: number }> {
    const now = Date.now();
    const expiresAt = now + ADMIN_SESSION_TTL_MS;
    const token = generateSecureToken(32);
    const tokenHash = await sha256Hex(token);

    this.sql.transaction(() => {
      this.sql.exec('DELETE FROM admin_sessions WHERE expires_at <= ?', now);
      this.sql.exec(
        'INSERT INTO admin_sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)',
        tokenHash,
        now,
        expiresAt
      );
    });

    return { token, expiresAt };
  }

  async validateAdminSession(token: string | null | undefined): Promise<boolean> {
    if (!token || token.trim().length < 20) return false;
    const now = Date.now();
    const tokenHash = await sha256Hex(token.trim());
    const rows = this.sql.exec<{ expires_at: number }>(
      'SELECT expires_at FROM admin_sessions WHERE token_hash = ?',
      tokenHash
    );
    if (rows.length === 0) return false;
    if (Number(rows[0].expires_at) <= now) {
      this.sql.exec('DELETE FROM admin_sessions WHERE token_hash = ?', tokenHash);
      return false;
    }
    return true;
  }

  async revokeAdminSession(token: string | null | undefined): Promise<void> {
    if (!token || !token.trim()) return;
    const tokenHash = await sha256Hex(token.trim());
    this.sql.exec('DELETE FROM admin_sessions WHERE token_hash = ?', tokenHash);
  }
}

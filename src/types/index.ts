export type DistributionDay = 'wednesday' | 'friday';

export interface DistributionInfo {
  id: DistributionDay;
  name: string; // "Mercoledì" | "Venerdì"
  fullTitle: string; // "Distribuzione Mercoledì"
  timeMeeting: string; // "19:00"
  timeDeparture: string; // "19:30"
  deadline: string; // "18:00"
  locationMeeting: string; // "Viale Brianza 36, Milano"
  destination: string; // "San Babila" or "Centrale / Repubblica"
  mapsUrl: string;
  isActive: boolean;
}

export type ProductCategory = 'essential' | 'other';

export interface ProductItem {
  id: string;
  name: string;
  sheetName?: string; // Exact cell string in Google Sheet column G (including emojis) for SUMIF matching
  category: ProductCategory;
  targetQuantity: number;
  unit: string;
  description?: string;
  isCustom?: boolean;
}

export interface SheetCellRef {
  section: 'bread' | 'meat' | 'cheese' | 'rest';
  rowIndex: number; // 1-indexed Google Sheet row number
  range: string; // e.g. "B5:C5" or "B26:E26"
}

export interface PledgeItem {
  productId: string;
  productName: string;
  quantity: number;
  unit?: string;
  isCustom?: boolean;
  sheetRef?: SheetCellRef;
}

export interface Pledge {
  id: string;
  distributionId: DistributionDay;
  volunteerId?: string;
  volunteerName: string; // e.g. "Zakariya K."
  isAnonymous: boolean;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  items: PledgeItem[];
  userToken?: string; // stored in volunteer's localStorage to allow modifying/deleting their pledge
  source?: 'webapp' | 'sheet';
  pendingSheetSync?: boolean;
  sheetRowRefs?: SheetCellRef[]; // Tracks all sheet rows belonging to this pledge (including presence-only rows)
}

export interface VolunteerRegistryEntry {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  notes?: string;
  createdAt: string;
}

export interface QuranVerse {
  arabic: string;
  translation: string;
  reference: string;
  surahNumber: number;
  ayahNumber: number;
}

export interface SheetSyncConfig {
  spreadsheetId: string;
  spreadsheetTitle?: string;
  wednesdayTabName: string;
  fridayTabName: string;
  autoSyncEnabled: boolean;
  lastSyncedAt?: string;
  lastSyncDirection?: 'pull' | 'push' | 'bilateral';
}

export interface AppSettings {
  whatsappPhone: string; // e.g. "+393401234567"
  videoGuideUrl: string; // e.g. "https://www.youtube.com/embed/dQw4w9WgXcQ" or guide modal
  coordinatorName: string;
  noticeBanner?: string;
  sheetSync?: SheetSyncConfig;
}

export interface ProductSummary {
  product: ProductItem;
  totalPromised: number;
  target: number;
  remaining: number;
  percent: number;
  isCompleted: boolean;
}

export interface DistributionState {
  currentDistribution: DistributionDay;
  distributions: Record<DistributionDay, DistributionInfo>;
  products: ProductItem[];
  pledges: Pledge[];
  settings: AppSettings;
  verses: QuranVerse[];
  pendingSheetSyncCount?: number;
}

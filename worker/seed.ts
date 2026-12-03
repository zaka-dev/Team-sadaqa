import type {
  AppSettings,
  DistributionDay,
  DistributionInfo,
  Pledge,
  ProductItem,
  QuranVerse,
  VolunteerRegistryEntry,
} from '../src/types/index.ts';

export interface SeedDataset {
  currentDistribution: DistributionDay;
  distributions: Record<DistributionDay, DistributionInfo>;
  products: ProductItem[];
  volunteersRegistry: VolunteerRegistryEntry[];
  pledges: Pledge[];
  settings: AppSettings;
  verses: QuranVerse[];
}

/**
 * Strictly synthetic seed dataset — contains ZERO personal names, ZERO real phone numbers,
 * and ZERO hardcoded credentials. Real coordinator data is imported separately via
 * the authenticated migration procedure.
 */
export const SYNTHETIC_SEED_DATA: SeedDataset = {
  currentDistribution: 'friday',
  distributions: {
    wednesday: {
      id: 'wednesday',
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
      id: 'friday',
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
      category: 'essential',
      targetQuantity: 40,
      unit: 'pz',
      description: 'Filone, baguette o pagnotte senza alcol etilico aggiunto',
    },
    {
      id: 'meat',
      name: 'Affettati Halal',
      sheetName: 'Affettati Halal',
      category: 'essential',
      targetQuantity: 4,
      unit: 'confezioni',
      description: 'Tacchino, pollo o manzo certificati Halal',
    },
    {
      id: 'cheese',
      name: 'Formaggio (conf. da 7 pezzi)',
      sheetName: 'Formaggio (conf. da 7pezzi)',
      category: 'essential',
      targetQuantity: 6,
      unit: 'confezioni',
      description: 'Formaggio a fette o porzioni pratiche',
    },
    { id: 'juice-large', name: 'Succo', sheetName: 'Succo', category: 'other', targetQuantity: 4, unit: 'bt' },
    { id: 'juice-brik', name: 'Succo Brik', sheetName: 'Succo Brik 🧃', category: 'other', targetQuantity: 40, unit: 'brik' },
    { id: 'napkins', name: 'Tovaglioli', sheetName: 'Tovaglioli 🗳️ ', category: 'other', targetQuantity: 40, unit: 'pacchetti' },
    { id: 'tissues', name: 'Fazzoletti', sheetName: 'Fazzoletti ', category: 'other', targetQuantity: 40, unit: 'pacchetti' },
    { id: 'wipes', name: 'Salviette', sheetName: 'Salviette', category: 'other', targetQuantity: 40, unit: 'conf' },
    { id: 'water', name: 'Acqua', sheetName: 'Acqua 🍶', category: 'other', targetQuantity: 40, unit: 'bottigliette' },
    { id: 'snacks', name: 'Merendine Halal', sheetName: 'Merendine Halal 🥐 ', category: 'other', targetQuantity: 40, unit: 'pz' },
    { id: 'soft-fruit', name: 'Frutta Morbida', sheetName: 'Frutta Morbida', category: 'other', targetQuantity: 40, unit: 'pz' },
    { id: 'cups-plastic', name: 'Bicchieri di plastica', sheetName: 'Bicchieri di plastica', category: 'other', targetQuantity: 40, unit: 'pz' },
    { id: 'cups-paper', name: 'Bicchieri di carta', sheetName: 'Bicchieri di carta', category: 'other', targetQuantity: 40, unit: 'pz' },
    { id: 'hot-tea', name: 'Tè Caldo', sheetName: 'Tè Caldo 🍵 ', category: 'other', targetQuantity: 2, unit: 'termos' },
    { id: 'soup', name: 'Zuppa', sheetName: 'Zuppa 🍲 ', category: 'other', targetQuantity: 2, unit: 'contenitori' },
    { id: 'milk', name: 'Latte', sheetName: 'Latte 🥛 ', category: 'other', targetQuantity: 4, unit: 'bt' },
    { id: 'underwear', name: 'Intimo', sheetName: 'Intimo', category: 'other', targetQuantity: 5, unit: 'pz' },
    { id: 'socks', name: 'Calze', sheetName: 'Calze 🧦 ', category: 'other', targetQuantity: 10, unit: 'pz' },
    { id: 'clothes', name: 'Vestiti', sheetName: 'Vestiti 👕 ', category: 'other', targetQuantity: 5, unit: 'pz' },
    { id: 'shoes', name: 'Scarpe', sheetName: 'Scarpe 👟 ', category: 'other', targetQuantity: 5, unit: 'pz' },
    { id: 'pads', name: 'Assorbenti', sheetName: 'Assorbenti ', category: 'other', targetQuantity: 5, unit: 'conf' },
    { id: 'salad', name: 'Insalata', sheetName: 'Insalata', category: 'other', targetQuantity: 5, unit: 'pz' },
  ],
  volunteersRegistry: [
    {
      id: 'demo-vol-1',
      firstName: 'Volontario',
      lastName: 'Demo A',
      phone: '',
      notes: 'Voce dimostrativa sintetica',
      createdAt: '2026-01-01',
    },
    {
      id: 'demo-vol-2',
      firstName: 'Volontario',
      lastName: 'Demo B',
      phone: '',
      notes: 'Voce dimostrativa sintetica',
      createdAt: '2026-01-01',
    },
  ],
  pledges: [
    {
      id: 'demo-pledge-1',
      distributionId: 'friday',
      volunteerName: 'Volontario Demo A.',
      isAnonymous: false,
      notes: '',
      createdAt: '2026-01-01T10:00:00.000Z',
      items: [
        { productId: 'bread', productName: 'Pane (senza alcol)', quantity: 20, unit: 'pz' },
        { productId: 'meat', productName: 'Affettati Halal', quantity: 2, unit: 'confezioni' },
      ],
      source: 'webapp',
      pendingSheetSync: false,
    },
    {
      id: 'demo-pledge-2',
      distributionId: 'wednesday',
      volunteerName: 'Volontario Demo B.',
      isAnonymous: false,
      notes: '',
      createdAt: '2026-01-01T10:00:00.000Z',
      items: [
        { productId: 'bread', productName: 'Pane (senza alcol)', quantity: 20, unit: 'pz' },
        { productId: 'cheese', productName: 'Formaggio (conf. da 7 pezzi)', quantity: 3, unit: 'confezioni' },
      ],
      source: 'webapp',
      pendingSheetSync: false,
    },
  ],
  settings: {
    whatsappPhone: '+390000000000',
    videoGuideUrl: '',
    coordinatorName: 'Team Sadaqa Coordinamento',
    noticeBanner: 'Scrivi che cosa porti entro le 18:00 per favore! Ritrovo alle 19:00 a Viale Brianza 36.',
    sheetSync: {
      spreadsheetId: '',
      spreadsheetTitle: '',
      wednesdayTabName: '',
      fridayTabName: '',
      autoSyncEnabled: true,
    },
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

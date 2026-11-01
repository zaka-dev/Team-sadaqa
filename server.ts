import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  DistributionState,
  VolunteerRegistryEntry,
  Pledge,
  ProductItem,
} from './src/types/index.ts';
import { searchVolunteerSuggestions } from './src/utils/distributionLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'sadaqa-db.json');

// Initial seed data based exactly on the Team Sadaqa Google Sheet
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
      category: 'essential' as const,
      targetQuantity: 40,
      unit: 'pz',
      description: 'Filone, baguette o pagnotte senza alcol etilico aggiunto',
    },
    {
      id: 'meat',
      name: 'Affettati Halal',
      category: 'essential' as const,
      targetQuantity: 4,
      unit: 'confezioni',
      description: 'Tacchino, pollo o manzo certificati Halal',
    },
    {
      id: 'cheese',
      name: 'Formaggio (conf. da 7 pezzi)',
      category: 'essential' as const,
      targetQuantity: 6,
      unit: 'confezioni',
      description: 'Formaggio a fette o porzioni pratiche',
    },
    // Altri prodotti dal Google Sheet
    { id: 'juice-large', name: 'Succo grande', category: 'other' as const, targetQuantity: 2, unit: 'bt' },
    { id: 'juice-brik', name: 'Succo Brik', category: 'other' as const, targetQuantity: 40, unit: 'brik' },
    { id: 'napkins', name: 'Tovaglioli', category: 'other' as const, targetQuantity: 40, unit: 'pacchetti' },
    { id: 'tissues', name: 'Fazzoletti', category: 'other' as const, targetQuantity: 40, unit: 'pacchetti' },
    { id: 'wipes', name: 'Salviette', category: 'other' as const, targetQuantity: 5, unit: 'conf' },
    { id: 'water', name: 'Acqua', category: 'other' as const, targetQuantity: 40, unit: 'bottigliette' },
    { id: 'snacks', name: 'Merendine Halal', category: 'other' as const, targetQuantity: 40, unit: 'pz' },
    { id: 'soft-fruit', name: 'Frutta Morbida (es. banane)', category: 'other' as const, targetQuantity: 40, unit: 'pz' },
    { id: 'cups-plastic', name: 'Bicchieri di plastica', category: 'other' as const, targetQuantity: 40, unit: 'pz' },
    { id: 'cups-paper', name: 'Bicchieri di carta', category: 'other' as const, targetQuantity: 40, unit: 'pz' },
    { id: 'hot-tea', name: 'Tè Caldo (termos)', category: 'other' as const, targetQuantity: 2, unit: 'termos' },
    { id: 'soup', name: 'Zuppa', category: 'other' as const, targetQuantity: 2, unit: 'contenitori' },
  ],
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
    // Pre-populate Zakariya K. with Latte x5 from the screenshot!
    {
      id: 'pledge-init-1',
      distributionId: 'friday' as const,
      volunteerId: 'vol-1',
      volunteerName: 'Zakariya K.',
      isAnonymous: false,
      notes: 'Porto anche cartoni per distribuire',
      createdAt: '2026-10-30T10:00:00.000Z',
      items: [
        { productId: 'custom-latte', productName: 'Latte', quantity: 5, unit: 'bt', isCustom: true },
        { productId: 'bread', productName: 'Pane (senza alcol)', quantity: 15, unit: 'pz' },
      ],
      userToken: 'demo-token-zakariya',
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
        { productId: 'soft-fruit', productName: 'Frutta Morbida (es. banane)', quantity: 20, unit: 'pz' },
      ],
      userToken: 'demo-token-amina',
    },
  ] as Pledge[],
  settings: {
    whatsappPhone: '+393401234567',
    videoGuideUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    coordinatorName: 'Team Sadaqa Coordinamento',
    noticeBanner: 'Scrivi che cosa porti entro le 18:00 per favore! Ritrovo alle 19:00 a Viale Brianza 36.',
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
    return JSON.parse(raw);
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // PUBLIC API ENDPOINTS

  // 1. Get current public state
  app.get('/api/state', (req, res) => {
    // Mask sensitive details in pledges if marked anonymous
    const sanitizedPledges = db.pledges.map((p: Pledge) => ({
      ...p,
      volunteerName: p.isAnonymous ? 'Volontario Anonimo' : p.volunteerName,
      // Do not leak internal volunteerId to public
      volunteerId: undefined,
    }));

    const response: DistributionState = {
      currentDistribution: db.currentDistribution,
      distributions: db.distributions,
      products: db.products,
      pledges: sanitizedPledges,
      settings: db.settings,
      verses: db.verses,
    };

    res.json(response);
  });

  // 2. Safe volunteer suggestions (autocomplete)
  app.get('/api/volunteers-suggest', (req, res) => {
    const q = (req.query.q as string) || '';
    const suggestions = searchVolunteerSuggestions(q, db.volunteersRegistry);
    res.json(suggestions);
  });

  // 3. Create a pledge
  app.post('/api/pledge', (req, res) => {
    const { distributionId, volunteerName, isAnonymous, items, notes, userToken, volunteerId } = req.body;

    if (!distributionId || !volunteerName || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Dati incompleti: specifica nome e almeno un prodotto.' });
    }

    // Filter valid items
    const validItems = items.filter((it: any) => Number(it.quantity) > 0 && it.productName?.trim());
    if (validItems.length === 0) {
      return res.status(400).json({ error: 'Inserisci una quantità valida maggiore di zero.' });
    }

    const newPledge: Pledge = {
      id: 'pledge-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
      distributionId,
      volunteerId: volunteerId || undefined,
      volunteerName: volunteerName.trim(),
      isAnonymous: Boolean(isAnonymous),
      notes: notes?.trim() || '',
      createdAt: new Date().toISOString(),
      items: validItems.map((it: any) => ({
        productId: it.productId || 'custom-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
        productName: it.productName.trim(),
        quantity: Number(it.quantity),
        unit: it.unit || 'pz',
        isCustom: Boolean(it.isCustom),
      })),
      userToken: userToken || 'token-' + Math.random().toString(36).substr(2, 9),
    };

    // If volunteer is not in registry, optionally record into private registry for convenience
    if (!volunteerId && !db.volunteersRegistry.some((v: VolunteerRegistryEntry) => `${v.firstName} ${v.lastName}`.toLowerCase().includes(volunteerName.toLowerCase()))) {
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
    const { items, notes, isAnonymous, userToken, volunteerName, isAdmin } = req.body;

    const index = db.pledges.findIndex((p: Pledge) => p.id === id);
    if (index === -1) {
      return res.status(404).json({ error: 'Impegno non trovato.' });
    }

    const existing = db.pledges[index];

    // Security check: allow if admin OR matches userToken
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

    db.pledges[index] = existing;
    saveDb(db);

    res.json({ success: true, pledge: existing });
  });

  // 5. Delete a pledge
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

  // ADMIN ENDPOINTS (Protected with password)

  // 6. Admin login
  app.post('/api/admin/login', (req, res) => {
    const { password } = req.body;
    if (password === db.adminPassword) {
      res.json({ success: true, token: db.adminPassword });
    } else {
      res.status(401).json({ error: 'Password non corretta.' });
    }
  });

  // Middleware to guard admin routes
  const requireAdmin = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const token = req.headers['x-admin-auth'] || req.query.adminToken;
    if (token === db.adminPassword) {
      next();
    } else {
      res.status(401).json({ error: 'Accesso riservato agli amministratori.' });
    }
  };

  // 7. Admin: Get full data (including phones and private notes)
  app.get('/api/admin/data', requireAdmin, (req, res) => {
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
      // Edit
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
      // Add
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
      // Ignore header line if present
      if (line.toLowerCase().includes('nome') && line.toLowerCase().includes('telefono')) continue;

      // Split by tab, semicolon, or comma
      const delimiter = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
      const parts = line.split(delimiter).map((p) => p.replace(/^["']|["']$/g, '').trim());

      if (parts[0]) {
        const firstName = parts[0];
        const lastName = parts[1] || '';
        const phone = parts[2] || '';
        const notes = parts[3] || '';

        db.volunteersRegistry.push({
          id: 'vol-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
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
      // Reset all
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

  // VITE DEV SERVER OR STATIC PRODUCTION
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Team Sadaqa app running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

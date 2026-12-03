import React, { useState, useEffect } from 'react';
import {
  X,
  Shield,
  Users,
  Package,
  Calendar,
  Settings,
  Plus,
  Trash2,
  Edit2,
  Download,
  Upload,
  MessageCircle,
  Copy,
  Check,
  Search,
  Lock,
  FileSpreadsheet,
} from 'lucide-react';
import {
  VolunteerRegistryEntry,
  Pledge,
  ProductItem,
  AppSettings,
  DistributionDay,
  DistributionInfo,
} from '../types/index.ts';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStateRefresh: () => Promise<void>;
  onOpenSheetSync: () => void;
  currentDay: DistributionDay;
  distributions: Record<DistributionDay, DistributionInfo>;
  adminToken: string;
  onAdminTokenChange: (token: string) => void;
}

export const AdminModal: React.FC<AdminModalProps> = ({
  isOpen,
  onClose,
  onStateRefresh,
  onOpenSheetSync,
  currentDay,
  distributions,
  adminToken,
  onAdminTokenChange,
}) => {
  const isAuthenticated = Boolean(adminToken);
  const [setupRequired, setSetupRequired] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'volunteers' | 'products' | 'pledges' | 'settings'>('volunteers');

  // Admin data
  const [volunteers, setVolunteers] = useState<VolunteerRegistryEntry[]>([]);
  const [allPledges, setAllPledges] = useState<Pledge[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  // Volunteer filters & forms
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddVolunteer, setShowAddVolunteer] = useState(false);
  const [newFirstName, setNewFirstName] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [editingVolunteerId, setEditingVolunteerId] = useState<string | null>(null);

  // CSV Import
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importStatus, setImportStatus] = useState('');

  // New product form
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdCategory, setNewProdCategory] = useState<'essential' | 'other'>('other');
  const [newProdTarget, setNewProdTarget] = useState(10);
  const [newProdUnit, setNewProdUnit] = useState('pz');

  // Copy feedback
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [loadingAction, setLoadingAction] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLoginError('');
    if (adminToken) {
      void fetchAdminData(adminToken);
      return;
    }

    let cancelled = false;
    setCheckingStatus(true);
    fetch('/api/admin/status', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) {
          setSetupRequired(Boolean(data?.setupRequired));
        }
      })
      .catch(() => {
        // Ignore transient status check failure
      })
      .finally(() => {
        if (!cancelled) setCheckingStatus(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, adminToken]);

  const showBanner = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 3000);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      if (setupRequired) {
        if (passwordInput.trim().length < 8) {
          setLoginError('Scegli una password di almeno 8 caratteri.');
          return;
        }
        if (passwordInput !== confirmPasswordInput) {
          setLoginError('Le due password non coincidono.');
          return;
        }
        const res = await fetch('/api/admin/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ password: passwordInput }),
        });
        const data = await res.json();
        if (res.ok && data.success && data.token) {
          setSetupRequired(false);
          setPasswordInput('');
          setConfirmPasswordInput('');
          onAdminTokenChange(data.token);
          await fetchAdminData(data.token);
        } else {
          setLoginError(data.error || 'Impossibile configurare la password amministratore.');
        }
        return;
      }

      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.token) {
        setPasswordInput('');
        onAdminTokenChange(data.token);
        await fetchAdminData(data.token);
      } else {
        if (data?.setupRequired) {
          setSetupRequired(true);
        }
        setLoginError(data.error || 'Password errata.');
      }
    } catch {
      setLoginError('Impossibile contattare il server.');
    }
  };

  const handleLogout = async () => {
    if (adminToken) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { 'x-admin-auth': adminToken },
        });
      } catch {
        // Ignore network error on logout
      }
    }
    onAdminTokenChange('');
  };

  const fetchAdminData = async (token: string) => {
    try {
      const res = await fetch('/api/admin/data', {
        headers: { 'x-admin-auth': token, Accept: 'application/json' },
      });
      if (res.status === 401) {
        onAdminTokenChange('');
        setLoginError('Sessione amministratore scaduta. Accedi di nuovo.');
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setVolunteers(data.volunteersRegistry || []);
        setAllPledges(data.pledges || []);
        setProducts(data.products || []);
        setSettings(data.settings || null);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFirstName.trim()) return;

    setLoadingAction(true);
    try {
      const res = await fetch('/api/admin/volunteers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-auth': adminToken,
        },
        body: JSON.stringify({
          id: editingVolunteerId || undefined,
          firstName: newFirstName.trim(),
          lastName: newLastName.trim(),
          phone: newPhone.trim(),
          notes: newNotes.trim(),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setVolunteers(data.volunteersRegistry);
        setShowAddVolunteer(false);
        setEditingVolunteerId(null);
        setNewFirstName('');
        setNewLastName('');
        setNewPhone('');
        setNewNotes('');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAction(false);
    }
  };

  const handleDeleteVolunteer = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/volunteers/${id}`, {
        method: 'DELETE',
        headers: { 'x-admin-auth': adminToken },
      });
      if (res.ok) {
        const data = await res.json();
        setVolunteers(data.volunteersRegistry);
        showBanner('Volontario rimosso dall’anagrafica.');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleImportCsv = async () => {
    if (!csvText.trim()) return;
    setLoadingAction(true);
    try {
      const res = await fetch('/api/admin/volunteers/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-auth': adminToken,
        },
        body: JSON.stringify({ csvContent: csvText }),
      });
      const data = await res.json();
      if (res.ok) {
        setVolunteers(data.volunteersRegistry);
        setImportStatus(`Importati ${data.count} volontari con successo!`);
        setCsvText('');
        setTimeout(() => {
          setShowCsvImport(false);
          setImportStatus('');
        }, 1500);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAction(false);
    }
  };

  const handleExportCsv = () => {
    const headers = 'Nome,Cognome,Telefono,Note\n';
    const rows = volunteers
      .map((v) => `"${v.firstName}","${v.lastName}","${v.phone}","${v.notes || ''}"`)
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `volontari_team_sadaqa_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleUpdateProductTarget = async (productId: string, newTarget: number) => {
    const updated = products.map((p) =>
      p.id === productId ? { ...p, targetQuantity: Math.max(0, newTarget) } : p
    );
    setProducts(updated);
    await saveProductsToBackend(updated);
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdName.trim()) return;

    const newProd: ProductItem = {
      id: 'prod-' + Date.now(),
      name: newProdName.trim(),
      category: newProdCategory,
      targetQuantity: Number(newProdTarget) || 0,
      unit: newProdUnit.trim() || 'pz',
    };

    const updated = [...products, newProd];
    setProducts(updated);
    setShowAddProduct(false);
    setNewProdName('');
    setNewProdTarget(10);
    await saveProductsToBackend(updated);
  };

  const handleDeleteProduct = async (productId: string) => {
    const updated = products.filter((p) => p.id !== productId);
    setProducts(updated);
    await saveProductsToBackend(updated);
    showBanner('Prodotto rimosso dal catalogo.');
  };

  const saveProductsToBackend = async (prods: ProductItem[]) => {
    try {
      await fetch('/api/admin/catalog', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-auth': adminToken,
        },
        body: JSON.stringify({ products: prods }),
      });
      await onStateRefresh();
    } catch (err) {
      console.error(err);
    }
  };

  const handleResetDistribution = async (day: DistributionDay) => {
    const dayName = day === 'wednesday' ? 'Mercoledì' : 'Venerdì';

    try {
      const res = await fetch('/api/admin/reset-distribution', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-auth': adminToken,
        },
        body: JSON.stringify({ distributionId: day }),
      });
      if (res.ok) {
        const data = await res.json();
        setAllPledges(data.pledges);
        await onStateRefresh();
        showBanner(`Distribuzione di ${dayName} azzerata per il nuovo ciclo.`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCopyWhatsAppSummary = (day: DistributionDay) => {
    const dayPledges = allPledges.filter((p) => p.distributionId === day);
    const dayTitle = day === 'wednesday' ? 'MERCOLEDÌ (San Babila)' : 'VENERDÌ (Centrale / Rep.)';

    const totals: Record<string, number> = {};
    for (const p of dayPledges) {
      for (const it of p.items) {
        totals[it.productName] = (totals[it.productName] || 0) + it.quantity;
      }
    }

    let text = `📢 *TEAM SADAQA - RIEPILOGO ${dayTitle}*\n`;
    text += `📍 Ritrovo ore 19:00 Viale Brianza 36 | Partenza 19:30\n\n`;
    text += `*📦 QUANTITÀ PROMESSE:*\n`;

    for (const [name, qty] of Object.entries(totals)) {
      text += `• ${name}: ${qty}\n`;
    }

    text += `\n*👥 VOLONTARI ADERENTI (${dayPledges.length}):*\n`;
    for (const p of dayPledges) {
      const itemsList = p.items.map((i) => `${i.productName} (${i.quantity})`).join(', ');
      text += `• ${p.volunteerName}: ${itemsList}${p.notes ? ` [${p.notes}]` : ''}\n`;
    }

    navigator.clipboard.writeText(text);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      await fetch('/api/admin/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-auth': adminToken,
        },
        body: JSON.stringify({ settings }),
      });
      await onStateRefresh();
      showBanner('Impostazioni salvate con successo!');
    } catch (err) {
      console.error(err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-4xl w-full overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.12)] border border-[#EAE3D4] my-auto flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-[#FAF9F5] px-5 py-4 border-b border-[#EFE9DF] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#FAF5E8] border border-[#DFBD69]/30 text-[#8C6914]">
              <Shield className="w-5 h-5 text-[#C5A059]" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-stone-900">Area Riservata Coordinatori</h2>
              <p className="text-xs text-stone-500">Gestione volontari, catalogo e distribuzioni Team Sadaqa</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isAuthenticated && (
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-full text-xs font-semibold text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                Esci
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi Area Admin"
              className="p-1.5 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Password / First-Run Setup Screen */}
        {!isAuthenticated ? (
          <div className="p-8 max-w-md mx-auto w-full my-auto text-center space-y-4">
            <div className="w-12 h-12 bg-[#FAF5E8] border border-[#DFBD69]/40 rounded-full flex items-center justify-center mx-auto text-[#8C6914]">
              <Lock className="w-6 h-6 text-[#C5A059]" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900">
                {setupRequired ? 'Configurazione Iniziale Admin' : 'Accesso Protetto'}
              </h3>
              <p className="text-xs text-stone-500 mt-1">
                {setupRequired
                  ? 'Nessun secret ADMIN_PASSWORD è ancora impostato. Scegli una password iniziale (minimo 8 caratteri) per proteggere l’Area Admin.'
                  : 'Inserisci la password di amministrazione per visualizzare l’anagrafica riservata.'}
              </p>
            </div>

            {checkingStatus ? (
              <p className="text-xs text-stone-400">Verifica configurazione...</p>
            ) : (
              <form onSubmit={handleLogin} className="space-y-3">
                {loginError && (
                  <div className="p-2.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold">
                    {loginError}
                  </div>
                )}
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={
                    setupRequired
                      ? 'Nuova password amministratore (min. 8 caratteri)'
                      : 'Inserisci la password amministratore'
                  }
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2DBD0] focus:border-[#DFBD69] focus:ring-2 focus:ring-[#DFBD69]/30 outline-none text-sm"
                />
                {setupRequired && (
                  <input
                    type="password"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Conferma password amministratore"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2DBD0] focus:border-[#DFBD69] focus:ring-2 focus:ring-[#DFBD69]/30 outline-none text-sm"
                  />
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#DFBD69] hover:bg-[#CFAB4E] text-[#1B1813] font-bold rounded-xl text-sm transition-colors cursor-pointer shadow-xs"
                >
                  {setupRequired ? 'Salva password e accedi' : 'Accedi'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <>
            {/* Nav Tabs */}
            <div className="flex border-b border-[#EFE9DF] px-5 pt-3 bg-white shrink-0 gap-3 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveTab('volunteers')}
                className={`pb-3 text-xs sm:text-sm font-bold flex items-center gap-1.5 border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'volunteers'
                    ? 'border-[#DFBD69] text-[#8C6914]'
                    : 'border-transparent text-stone-400 hover:text-stone-800'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Anagrafica Volontari ({volunteers.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('products')}
                className={`pb-3 text-xs sm:text-sm font-bold flex items-center gap-1.5 border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'products'
                    ? 'border-[#DFBD69] text-[#8C6914]'
                    : 'border-transparent text-stone-400 hover:text-stone-800'
                }`}
              >
                <Package className="w-4 h-4" />
                <span>Prodotti & Obiettivi ({products.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('pledges')}
                className={`pb-3 text-xs sm:text-sm font-bold flex items-center gap-1.5 border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'pledges'
                    ? 'border-[#DFBD69] text-[#8C6914]'
                    : 'border-transparent text-stone-400 hover:text-stone-800'
                }`}
              >
                <Calendar className="w-4 h-4" />
                <span>Presenze & WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`pb-3 text-xs sm:text-sm font-bold flex items-center gap-1.5 border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'settings'
                    ? 'border-[#DFBD69] text-[#8C6914]'
                    : 'border-transparent text-stone-400 hover:text-stone-800'
                }`}
              >
                <Settings className="w-4 h-4" />
                <span>Impostazioni</span>
              </button>
            </div>

            {/* TAB CONTENT */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {statusBanner && (
                <div className="p-3 rounded-xl bg-[#EEF6F1] border border-[#14532D]/25 text-[#14532D] text-xs font-bold">
                  {statusBanner}
                </div>
              )}
              {/* TAB 1: VOLUNTEERS DIRECTORY */}
              {activeTab === 'volunteers' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cerca volontario per nome, telefono o note..."
                        className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-[#E2DBD0] bg-white focus:border-[#DFBD69]"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVolunteerId(null);
                          setNewFirstName('');
                          setNewLastName('');
                          setNewPhone('');
                          setNewNotes('');
                          setShowAddVolunteer(true);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 bg-[#DFBD69] hover:bg-[#CFAB4E] text-[#1B1813] font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-2xs"
                      >
                        <Plus className="w-4 h-4" />
                        <span>+ Nuovo Volontario</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowCsvImport(!showCsvImport)}
                        className="inline-flex items-center gap-1 px-3 py-2 bg-white hover:bg-[#FAF8F3] text-stone-800 border border-[#E2DBD0] font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                        title="Incolla elenco da Excel o CSV"
                      >
                        <Upload className="w-4 h-4 text-[#C5A059]" />
                        <span>Importa Excel/CSV</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="inline-flex items-center gap-1 px-3 py-2 bg-white hover:bg-[#FAF8F3] text-stone-800 border border-[#E2DBD0] font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                        title="Scarica rubrica volontari"
                      >
                        <Download className="w-4 h-4 text-[#C5A059]" />
                        <span>Esporta CSV</span>
                      </button>
                    </div>
                  </div>

                  {/* CSV Import Box */}
                  {showCsvImport && (
                    <div className="p-4 bg-[#FAF9F5] rounded-2xl border border-[#DFBD69]/40 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#8C6914]">
                          Importazione rapida da Excel o Google Sheets
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowCsvImport(false)}
                          className="text-stone-400 hover:text-stone-700"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-stone-600">
                        Copia le celle da Excel (colonne: Nome, Cognome, Telefono, Note) e incollale qui sotto:
                      </p>
                      <textarea
                        rows={4}
                        value={csvText}
                        onChange={(e) => setCsvText(e.target.value)}
                        placeholder="Zakariya	Khaissar	+393401234567	Referente venerdì&#10;Amina	Benali	+393339876543	Disponibile con auto"
                        className="w-full p-2.5 text-xs font-mono bg-white border border-[#E2DBD0] rounded-xl"
                      />
                      {importStatus && (
                        <p className="text-xs font-bold text-emerald-700">{importStatus}</p>
                      )}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowCsvImport(false)}
                          className="px-3 py-1.5 text-xs text-stone-500 hover:text-stone-800"
                        >
                          Chiudi
                        </button>
                        <button
                          type="button"
                          onClick={handleImportCsv}
                          disabled={loadingAction || !csvText.trim()}
                          className="px-4 py-1.5 bg-[#DFBD69] text-[#1B1813] font-bold rounded-lg text-xs hover:bg-[#CFAB4E] shadow-2xs"
                        >
                          Importa adesso
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Add / Edit Volunteer Form */}
                  {showAddVolunteer && (
                    <form
                      onSubmit={handleSaveVolunteer}
                      className="p-4 bg-[#FAF9F5] rounded-2xl border border-[#EAE3D4] space-y-3"
                    >
                      <span className="text-xs font-bold text-stone-900 block">
                        {editingVolunteerId ? 'Modifica Volontario' : 'Aggiungi Nuovo Volontario'}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="block text-stone-600 mb-1">Nome *</label>
                          <input
                            type="text"
                            required
                            value={newFirstName}
                            onChange={(e) => setNewFirstName(e.target.value)}
                            className="w-full p-2 bg-white rounded-lg border border-[#E2DBD0]"
                          />
                        </div>
                        <div>
                          <label className="block text-stone-600 mb-1">Cognome</label>
                          <input
                            type="text"
                            value={newLastName}
                            onChange={(e) => setNewLastName(e.target.value)}
                            className="w-full p-2 bg-white rounded-lg border border-[#E2DBD0]"
                          />
                        </div>
                        <div>
                          <label className="block text-stone-600 mb-1">Telefono</label>
                          <input
                            type="text"
                            value={newPhone}
                            onChange={(e) => setNewPhone(e.target.value)}
                            placeholder="+39 340 ..."
                            className="w-full p-2 bg-white rounded-lg border border-[#E2DBD0] font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-stone-600 mb-1">Note interne</label>
                          <input
                            type="text"
                            value={newNotes}
                            onChange={(e) => setNewNotes(e.target.value)}
                            placeholder="Es. Auto capiente, prepara panini..."
                            className="w-full p-2 bg-white rounded-lg border border-[#E2DBD0]"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowAddVolunteer(false)}
                          className="px-3 py-1.5 text-xs text-stone-500 hover:text-stone-800"
                        >
                          Annulla
                        </button>
                        <button
                          type="submit"
                          disabled={loadingAction}
                          className="px-4 py-1.5 bg-[#DFBD69] hover:bg-[#CFAB4E] text-[#1B1813] font-bold rounded-lg text-xs"
                        >
                          Salva
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Volunteers Table */}
                  <div className="overflow-x-auto border border-[#EAE3D4] rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF9F5] border-b border-[#EFE9DF] text-stone-400 uppercase font-semibold text-[10px]">
                        <tr>
                          <th className="py-2.5 px-3">Nome & Cognome</th>
                          <th className="py-2.5 px-3">Telefono</th>
                          <th className="py-2.5 px-3 hidden sm:table-cell">Note Identificative</th>
                          <th className="py-2.5 px-3 text-right">Azioni</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2EDE4]">
                        {volunteers
                          .filter((v) => {
                            const q = searchQuery.toLowerCase();
                            return (
                              v.firstName.toLowerCase().includes(q) ||
                              v.lastName.toLowerCase().includes(q) ||
                              v.phone.includes(q) ||
                              (v.notes && v.notes.toLowerCase().includes(q))
                            );
                          })
                          .map((v) => (
                            <tr key={v.id} className="hover:bg-[#FAF8F3]">
                              <td className="py-2.5 px-3 font-bold text-stone-900">
                                {v.firstName} {v.lastName}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-stone-700">
                                {v.phone ? (
                                  <a
                                    href={`https://wa.me/${v.phone.replace(/[^0-9]/g, '')}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[#25D366] hover:underline font-semibold"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    <span className="text-stone-800">{v.phone}</span>
                                  </a>
                                ) : (
                                  <span className="text-stone-300 italic">Non indicato</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-stone-600 hidden sm:table-cell">
                                {v.notes || '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingVolunteerId(v.id);
                                      setNewFirstName(v.firstName);
                                      setNewLastName(v.lastName);
                                      setNewPhone(v.phone);
                                      setNewNotes(v.notes || '');
                                      setShowAddVolunteer(true);
                                    }}
                                    className="p-1 text-stone-400 hover:text-stone-800"
                                    title="Modifica"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteVolunteer(v.id)}
                                    className="p-1 text-stone-300 hover:text-rose-600"
                                    title="Elimina"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 2: PRODUCTS */}
              {activeTab === 'products' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-stone-900">
                        Catalogo Prodotti & Obiettivi
                      </h3>
                      <p className="text-xs text-stone-500">
                        Modifica gli obiettivi settimanali visualizzati dai volontari
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowAddProduct(true)}
                      className="inline-flex items-center gap-1 px-3 py-2 bg-[#DFBD69] hover:bg-[#CFAB4E] text-[#1B1813] font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-2xs"
                    >
                      <Plus className="w-4 h-4" />
                      <span>+ Nuovo Prodotto</span>
                    </button>
                  </div>

                  {showAddProduct && (
                    <form
                      onSubmit={handleAddProduct}
                      className="p-4 bg-[#FAF9F5] rounded-2xl border border-[#EAE3D4] space-y-3"
                    >
                      <span className="text-xs font-bold text-stone-900 block">
                        Nuovo Prodotto nel Catalogo
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                        <div className="sm:col-span-2">
                          <label className="block text-stone-600 mb-1">Nome Prodotto</label>
                          <input
                            type="text"
                            required
                            value={newProdName}
                            onChange={(e) => setNewProdName(e.target.value)}
                            placeholder="Es. Brioches Halal"
                            className="w-full p-2 bg-white rounded-lg border border-[#E2DBD0]"
                          />
                        </div>
                        <div>
                          <label className="block text-stone-600 mb-1">Quantità Obiettivo</label>
                          <input
                            type="number"
                            min="0"
                            value={newProdTarget}
                            onChange={(e) => setNewProdTarget(parseInt(e.target.value) || 0)}
                            className="w-full p-2 bg-white rounded-lg border border-[#E2DBD0] font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-stone-600 mb-1">Unità di misura</label>
                          <input
                            type="text"
                            value={newProdUnit}
                            onChange={(e) => setNewProdUnit(e.target.value)}
                            placeholder="pz, conf, bt..."
                            className="w-full p-2 bg-white rounded-lg border border-[#E2DBD0]"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowAddProduct(false)}
                          className="px-3 py-1 text-xs text-stone-500 hover:text-stone-800"
                        >
                          Annulla
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 bg-[#DFBD69] hover:bg-[#CFAB4E] text-[#1B1813] font-bold rounded-lg text-xs"
                        >
                          Aggiungi al catalogo
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="overflow-x-auto border border-[#EAE3D4] rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF9F5] border-b border-[#EFE9DF] text-stone-400 uppercase font-semibold text-[10px]">
                        <tr>
                          <th className="py-2.5 px-3">Prodotto</th>
                          <th className="py-2.5 px-3">Categoria</th>
                          <th className="py-2.5 px-3">Obiettivo Settimanale</th>
                          <th className="py-2.5 px-3 text-right">Rimuovi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2EDE4]">
                        {products.map((p) => (
                          <tr key={p.id} className="hover:bg-[#FAF9F5]">
                            <td className="py-2.5 px-3 font-bold text-stone-900">{p.name}</td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                                  p.category === 'essential'
                                    ? 'bg-[#FAF5E8] border-[#DFBD69]/40 text-[#8C6914]'
                                    : 'bg-stone-50 border-stone-200 text-stone-600'
                                }`}
                              >
                                {p.category === 'essential' ? 'Essenziale' : 'Altro'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min="0"
                                  value={p.targetQuantity}
                                  onChange={(e) =>
                                    handleUpdateProductTarget(p.id, parseInt(e.target.value) || 0)
                                  }
                                  className="w-16 p-1 text-center font-mono font-bold border border-[#E2DBD0] rounded bg-white text-xs"
                                />
                                <span className="text-stone-400 font-medium">{p.unit}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(p.id)}
                                className="p-1 text-stone-300 hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 3: PLEDGES & BROADCAST */}
              {activeTab === 'pledges' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-stone-900">
                        Riepilogo Distribuzioni & Gruppo WhatsApp
                      </h3>
                      <p className="text-xs text-stone-500">
                        Copia il messaggio preformattato per il gruppo WhatsApp
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyWhatsAppSummary('wednesday')}
                        className="inline-flex items-center gap-1 px-3 py-2 bg-white hover:bg-[#FAF8F3] text-stone-800 border border-[#E2DBD0] font-bold rounded-xl text-xs transition-colors cursor-pointer"
                      >
                        {copiedSummary ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-[#C5A059]" />}
                        <span>Copia Mercoledì</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyWhatsAppSummary('friday')}
                        className="inline-flex items-center gap-1 px-3 py-2 bg-[#DFBD69] hover:bg-[#CFAB4E] text-[#1B1813] font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-2xs"
                      >
                        {copiedSummary ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        <span>Copia Venerdì</span>
                      </button>
                    </div>
                  </div>

                  {/* Reset action */}
                  <div className="p-4 bg-[#FAF9F5] rounded-2xl border border-[#DFBD69]/30 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold text-[#8C6914] block">
                        Nuova Settimana (Archiviazione & Reset)
                      </span>
                      <p className="text-xs text-stone-600">
                        A fine distribuzione puoi azzerare gli impegni per iniziare il nuovo ciclo.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleResetDistribution('wednesday')}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#DFBD69]/40 bg-white text-stone-800 hover:bg-[#FAF8F3]"
                      >
                        Azzera Mercoledì
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResetDistribution('friday')}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#DFBD69]/40 bg-white text-stone-800 hover:bg-[#FAF8F3]"
                      >
                        Azzera Venerdì
                      </button>
                    </div>
                  </div>

                  {/* Pledges table */}
                  <div className="border border-[#EAE3D4] rounded-2xl overflow-hidden">
                    <div className="bg-[#FAF9F5] px-4 py-2 border-b border-[#EFE9DF] text-xs font-bold text-stone-700">
                      Tutte le adesioni registrate ({allPledges.length})
                    </div>
                    <div className="max-h-60 overflow-y-auto divide-y divide-[#F2EDE4] text-xs">
                      {allPledges.length === 0 ? (
                        <p className="p-4 text-center text-stone-400">Nessuna adesione registrata.</p>
                      ) : (
                        allPledges.map((p) => (
                          <div key={p.id} className="p-3 flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-stone-900">{p.volunteerName}</span>
                                <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#FAF8F3] border border-[#EDE7DC] text-stone-600">
                                  {p.distributionId === 'wednesday' ? 'Mercoledì' : 'Venerdì'}
                                </span>
                                {p.isAnonymous && (
                                  <span className="text-[10px] bg-[#FAF5E8] border border-[#DFBD69]/30 text-[#8C6914] px-1.5 py-0.5 rounded">
                                    Anonimo al pubblico
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {p.items.map((it, idx) => (
                                  <span
                                    key={idx}
                                    className="bg-white border border-[#EAE3D4] px-2 py-0.5 rounded text-stone-700 font-medium"
                                  >
                                    {it.productName}: <strong>{it.quantity} {it.unit || 'pz'}</strong>
                                  </span>
                                ))}
                              </div>
                              {p.notes && (
                                <p className="text-[11px] text-stone-500 italic mt-0.5">
                                  Nota: &ldquo;{p.notes}&rdquo;
                                </p>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: SETTINGS */}
              {activeTab === 'settings' && settings && (
                <form onSubmit={handleSaveSettings} className="space-y-4 max-w-xl">
                  <div className="p-4 rounded-2xl bg-[#EEF6F1] border border-[#14532D]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-extrabold text-[#14532D] block">
                        Sincronizzazione Bilaterale Google Sheets
                      </span>
                      <span className="text-xs text-stone-600">
                        Collega il foglio condiviso per aggiornare in tempo reale Mercoledì e Venerdì.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSheetSync();
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-full bg-[#14532D] hover:bg-[#0F3F22] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Configura Google Sheet</span>
                    </button>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-stone-900">
                      Configurazioni Generali
                    </h3>
                    <p className="text-xs text-stone-500">
                      Numeri di contatto e link assistenza per i volontari
                    </p>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block text-stone-700 font-bold mb-1">
                        Numero WhatsApp Coordinatore (con prefisso internazionale)
                      </label>
                      <input
                        type="text"
                        value={settings.whatsappPhone}
                        onChange={(e) =>
                          setSettings({ ...settings, whatsappPhone: e.target.value })
                        }
                        placeholder="+39 340 1234567"
                        className="w-full p-2.5 rounded-xl border border-[#E2DBD0] font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-stone-700 font-bold mb-1">
                        URL Video Guida / Tutorial
                      </label>
                      <input
                        type="text"
                        value={settings.videoGuideUrl}
                        onChange={(e) =>
                          setSettings({ ...settings, videoGuideUrl: e.target.value })
                        }
                        placeholder="https://www.youtube.com/embed/..."
                        className="w-full p-2.5 rounded-xl border border-[#E2DBD0] font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-stone-700 font-bold mb-1">
                        Avviso / Promemoria in Evidenza
                      </label>
                      <textarea
                        rows={2}
                        value={settings.noticeBanner || ''}
                        onChange={(e) =>
                          setSettings({ ...settings, noticeBanner: e.target.value })
                        }
                        className="w-full p-2.5 rounded-xl border border-[#E2DBD0]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="py-2.5 px-5 bg-[#DFBD69] hover:bg-[#CFAB4E] text-[#1B1813] font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
                  >
                    Salva Impostazioni
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

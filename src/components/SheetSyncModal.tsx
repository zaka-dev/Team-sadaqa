import React, { useState, useEffect } from 'react';
import {
  X,
  FileSpreadsheet,
  RefreshCw,
  CheckCircle2,
  ExternalLink,
  Link2,
  Unlink,
  UploadCloud,
  LogOut,
  AlertCircle,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { DistributionDay, SheetSyncConfig } from '../types/index.ts';
import { GoogleSignInButton } from './GoogleSignInButton.tsx';

interface SheetSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  googleUser: User | null;
  hasGoogleToken: boolean;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  sheetSync?: SheetSyncConfig;
  activeDay: DistributionDay;
  pendingCount: number;
  isSyncing: boolean;
  onInspectSheet: (urlOrId: string) => Promise<{
    spreadsheetId: string;
    spreadsheetTitle: string;
    tabs: string[];
    suggestedWednesdayTab: string;
    suggestedFridayTab: string;
  }>;
  onSaveConfig: (config: {
    spreadsheetId: string;
    spreadsheetTitle: string;
    wednesdayTabName: string;
    fridayTabName: string;
    autoSyncEnabled: boolean;
  }) => Promise<void>;
  onDisconnectSheet: () => Promise<void>;
  onPullNow: () => Promise<void>;
  onRequestPushPending: () => void;
  isAdminAuthenticated: boolean;
  onOpenAdmin: () => void;
}

export const SheetSyncModal: React.FC<SheetSyncModalProps> = ({
  isOpen,
  onClose,
  googleUser,
  hasGoogleToken,
  onGoogleSignIn,
  onGoogleSignOut,
  sheetSync,
  activeDay,
  pendingCount,
  isSyncing,
  onInspectSheet,
  onSaveConfig,
  onDisconnectSheet,
  onPullNow,
  onRequestPushPending,
  isAdminAuthenticated,
  onOpenAdmin,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Inspected spreadsheet state
  const [inspectedId, setInspectedId] = useState('');
  const [inspectedTitle, setInspectedTitle] = useState('');
  const [availableTabs, setAvailableTabs] = useState<string[]>([]);
  const [wedTab, setWedTab] = useState('');
  const [friTab, setFriTab] = useState('');
  const [autoSync, setAutoSync] = useState(true);

  const isConnected = Boolean(sheetSync?.spreadsheetId);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    if (sheetSync?.spreadsheetId) {
      setUrlInput(`https://docs.google.com/spreadsheets/d/${sheetSync.spreadsheetId}/edit`);
      setInspectedId(sheetSync.spreadsheetId);
      setInspectedTitle(sheetSync.spreadsheetTitle || 'Google Sheet Team Sadaqa');
      setWedTab(sheetSync.wednesdayTabName || '');
      setFriTab(sheetSync.fridayTabName || '');
      setAutoSync(sheetSync.autoSyncEnabled !== false);
    }
  }, [isOpen, sheetSync]);

  if (!isOpen) return null;

  const handleSignInClick = async () => {
    setErrorMsg(null);
    setAuthLoading(true);
    try {
      await onGoogleSignIn();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Accesso con Google non completato.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setInspectLoading(true);
    try {
      const info = await onInspectSheet(urlInput.trim());
      setInspectedId(info.spreadsheetId);
      setInspectedTitle(info.spreadsheetTitle);
      setAvailableTabs(info.tabs);
      setWedTab(info.suggestedWednesdayTab);
      setFriTab(info.suggestedFridayTab);
      setSuccessMsg(`Trovato "${info.spreadsheetTitle}" (${info.tabs.length} schede). Verifica le schede e salva.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossibile leggere il Google Sheet.');
    } finally {
      setInspectLoading(false);
    }
  };

  const handleSave = async () => {
    if (!inspectedId) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSavingConfig(true);
    try {
      await onSaveConfig({
        spreadsheetId: inspectedId,
        spreadsheetTitle: inspectedTitle || 'Google Sheet Team Sadaqa',
        wednesdayTabName: wedTab,
        fridayTabName: friTab,
        autoSyncEnabled: autoSync,
      });
      setSuccessMsg('Collegamento salvato e dati sincronizzati in tempo reale dal Google Sheet.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Errore nel salvataggio del collegamento.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handlePull = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await onPullNow();
      setSuccessMsg('Dati aggiornati dal Google Sheet.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossibile leggere dal Google Sheet.');
    }
  };

  const formatLastSynced = (iso?: string) => {
    if (!iso) return 'Mai sincronizzato';
    try {
      return new Intl.DateTimeFormat('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-sync-modal-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-xl w-full overflow-hidden shadow-[0_12px_40px_rgba(0,0,0,0.14)] border border-[#EAE3D4] my-auto flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#FAF9F5] px-5 py-4 border-b border-[#EFE9DF] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#EEF6F1] border border-[#14532D]/20 text-[#14532D] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="sheet-sync-modal-title"
                className="text-base sm:text-lg font-extrabold text-stone-900 truncate"
              >
                Sincronizzazione Google Sheet
              </h2>
              <p className="text-xs text-stone-500">
                Aggiornamento bilaterale in tempo reale tra app e foglio condiviso
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi pannello sincronizzazione"
            className="w-10 h-10 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-800 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-2xl bg-[#EEF6F1] border border-[#14532D]/25 text-[#14532D] text-xs sm:text-sm flex items-start gap-2.5 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* STEP 1: Google Account Auth */}
          <section className="rounded-2xl border border-[#EAE4D7] bg-[#FAF9F5] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-stone-500">
                1. Account Google Sheets
              </span>
              {googleUser && hasGoogleToken && (
                <span className="text-xs font-bold text-[#15803D] inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Connesso
                </span>
              )}
            </div>

            {googleUser && hasGoogleToken ? (
              <div className="flex items-center justify-between gap-3 bg-white p-3 rounded-xl border border-[#EAE4D7]">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-stone-900 truncate">
                    {googleUser.displayName || 'Account Google'}
                  </p>
                  <p className="text-xs text-stone-500 truncate">
                    {googleUser.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onGoogleSignOut}
                  className="min-h-[38px] px-3 py-1.5 rounded-full border border-[#E2DBD0] hover:bg-stone-50 text-stone-600 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Esci</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-stone-600 leading-relaxed">
                  Accedi con un account Google che ha accesso in modifica al Google Sheet di Team Sadaqa per leggere e aggiornare le celle in tempo reale.
                </p>
                <GoogleSignInButton
                  onClick={handleSignInClick}
                  loading={authLoading}
                />
              </div>
            )}
          </section>

          {/* STEP 2: Connect & Map Tabs (Admin-protected configuration) */}
          <section className="rounded-2xl border border-[#EAE4D7] bg-white p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-stone-500 block">
                2. Collega il foglio della distribuzione
              </span>
              {!isAdminAuthenticated && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="text-xs font-bold text-[#8C6914] hover:underline cursor-pointer"
                >
                  Accedi come Admin
                </button>
              )}
            </div>

            {!isAdminAuthenticated && (
              <p className="text-[11px] text-stone-600 bg-[#FAF9F5] border border-[#EAE4D7] rounded-xl px-3 py-2">
                Per modificare il foglio Google collegato o le schede di Mercoledì/Venerdì è richiesto l’accesso Area Admin.
              </p>
            )}

            <form onSubmit={handleInspect} className="space-y-2.5">
              <label
                htmlFor="sheet-url-input"
                className="block text-xs font-semibold text-stone-700"
              >
                Link o ID del Google Sheet
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="sheet-url-input"
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  disabled={!isAdminAuthenticated}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="flex-1 min-h-[44px] px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-[#E2DBD0] bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={!isAdminAuthenticated || !hasGoogleToken || inspectLoading || !urlInput.trim()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#14532D] hover:bg-[#0F3F22] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                >
                  <Link2 className="w-4 h-4" />
                  <span>{inspectLoading ? 'Lettura...' : 'Leggi fogli'}</span>
                </button>
              </div>
            </form>

            {/* Tab Selection after Inspection or Existing Config */}
            {(availableTabs.length > 0 || isConnected) && (
              <div className="pt-3 border-t border-[#F2EDE3] space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500">Documento selezionato</span>
                  <span className="font-bold text-stone-900 truncate">
                    {inspectedTitle}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="wednesday-tab-select"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      Scheda Mercoledì
                    </label>
                    {availableTabs.length > 0 ? (
                      <select
                        id="wednesday-tab-select"
                        value={wedTab}
                        onChange={(e) => setWedTab(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#E2DBD0] bg-[#FAF9F5] focus:bg-white"
                      >
                        <option value="">— Non collegata —</option>
                        {availableTabs.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id="wednesday-tab-select"
                        type="text"
                        value={wedTab}
                        onChange={(e) => setWedTab(e.target.value)}
                        placeholder="Es. Distribuzione Mercoledì"
                        className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#E2DBD0] bg-[#FAF9F5]"
                      />
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="friday-tab-select"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      Scheda Venerdì
                    </label>
                    {availableTabs.length > 0 ? (
                      <select
                        id="friday-tab-select"
                        value={friTab}
                        onChange={(e) => setFriTab(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#E2DBD0] bg-[#FAF9F5] focus:bg-white"
                      >
                        <option value="">— Non collegata —</option>
                        {availableTabs.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id="friday-tab-select"
                        type="text"
                        value={friTab}
                        onChange={(e) => setFriTab(e.target.value)}
                        placeholder="Es. Distribuzione Venerdì"
                        className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#E2DBD0] bg-[#FAF9F5]"
                      />
                    )}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-stone-800 block">
                      Aggiornamento automatico in tempo reale
                    </span>
                    <span className="text-[11px] text-stone-500">
                      Controlla le modifiche sul Google Sheet ogni 25 secondi quando la pagina è attiva
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={autoSync}
                    onChange={(e) => setAutoSync(e.target.checked)}
                    disabled={!isAdminAuthenticated}
                    className="w-5 h-5 accent-[#14532D] rounded cursor-pointer disabled:opacity-40"
                  />
                </label>

                <button
                  type="button"
                  disabled={!isAdminAuthenticated || !hasGoogleToken || savingConfig || (!wedTab && !friTab)}
                  onClick={handleSave}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#DFBD69] hover:bg-[#D4AE50] text-[#1C1814] font-extrabold text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-40"
                >
                  {savingConfig ? 'Salvataggio e sincronizzazione...' : 'Salva collegamento e sincronizza ora'}
                </button>
              </div>
            )}
          </section>

          {/* STEP 3: Active Sync Controls */}
          {isConnected && (
            <section className="rounded-2xl border border-[#14532D]/20 bg-[#EEF6F1]/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold text-[#14532D] block">
                    Sincronizzazione bilaterale attiva
                  </span>
                  <span className="text-[11px] text-stone-600">
                    Ultimo aggiornamento: {formatLastSynced(sheetSync?.lastSyncedAt)}
                  </span>
                </div>
                <a
                  href={`https://docs.google.com/spreadsheets/d/${sheetSync?.spreadsheetId}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#14532D] hover:underline"
                >
                  <span>Apri foglio</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {!hasGoogleToken && (
                <p className="text-[11px] text-stone-600 bg-white/80 border border-[#14532D]/15 rounded-xl px-3 py-2">
                  Lettura in tempo reale attiva per i fogli condivisi con link. Accedi con Google sopra per abilitare anche la scrittura diretta dalla webapp al foglio.
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={handlePull}
                  className="min-h-[42px] px-4 py-2 rounded-full bg-white hover:bg-[#FAF9F5] border border-[#14532D]/25 text-[#14532D] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Sincronizzazione...' : 'Leggi dal Foglio ora'}</span>
                </button>

                {pendingCount > 0 && (
                  <button
                    type="button"
                    disabled={!hasGoogleToken || isSyncing}
                    onClick={onRequestPushPending}
                    className="min-h-[42px] px-4 py-2 rounded-full bg-[#14532D] hover:bg-[#0F3F22] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>
                      Invia {pendingCount} {pendingCount === 1 ? 'adesione' : 'adesioni'} al Foglio (
                      {activeDay === 'wednesday' ? 'Mercoledì' : 'Venerdì'})
                    </span>
                  </button>
                )}

                {isAdminAuthenticated && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onDisconnectSheet();
                      setAvailableTabs([]);
                      setSuccessMsg('Google Sheet scollegato.');
                    }}
                    className="min-h-[42px] px-3.5 py-2 rounded-full bg-white hover:bg-rose-50 border border-stone-200 text-stone-600 hover:text-rose-700 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer ml-auto"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    <span>Scollega</span>
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

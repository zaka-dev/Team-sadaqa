/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { CheckCircle, FileSpreadsheet, RefreshCw, UploadCloud, AlertCircle } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  DistributionDay,
  DistributionState,
  Pledge,
  PledgeItem,
} from './types/index.ts';
import {
  calculateProductSummaries,
  getAutoDistribution,
  getEssentialsOverview,
} from './utils/distributionLogic.ts';
import {
  initAuth,
  googleSignIn,
  googleSignOut,
  getAccessToken,
  clearAccessToken,
} from './utils/googleAuth.ts';
import { Header, ActiveView } from './components/Header.tsx';
import { QuranBanner } from './components/QuranBanner.tsx';
import { AutoDistributionCard } from './components/AutoDistributionCard.tsx';
import { ParticipantsSummaryCard } from './components/ParticipantsSummaryCard.tsx';
import { ParticipantsScreen } from './components/ParticipantsScreen.tsx';
import { EssentialsGrid } from './components/EssentialsGrid.tsx';
import { ProdottiRimanentiCard } from './components/ProdottiRimanentiCard.tsx';
import { OrganizationAndDirectionsCard } from './components/OrganizationAndDirectionsCard.tsx';
import { PledgeModal } from './components/PledgeModal.tsx';
import { HelpAndFaqModal } from './components/HelpAndFaqModal.tsx';
import { AdminModal } from './components/AdminModal.tsx';
import { SheetSyncModal } from './components/SheetSyncModal.tsx';
import {
  SheetConfirmDialog,
  SheetConfirmSummary,
} from './components/SheetConfirmDialog.tsx';
import { FooterBar } from './components/FooterBar.tsx';

interface PledgeSavePayload {
  id?: string;
  distributionId: DistributionDay;
  volunteerName: string;
  isAnonymous: boolean;
  items: PledgeItem[];
  notes?: string;
  volunteerId?: string;
}

/**
 * Safely parses JSON from an HTTP response without throwing SyntaxError on HTML proxy/fallback pages
 */
async function parseJsonResponse<T = any>(res: Response): Promise<{ ok: boolean; status: number; data: T | null }> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return { ok: false, status: res.status, data: null };
  }
  try {
    const data = (await res.json()) as T;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: res.status, data: null };
  }
}

export default function App() {
  const [state, setState] = useState<DistributionState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Automatic distribution day calculation without manual switcher
  const autoInfo = useMemo(() => getAutoDistribution(new Date()), []);
  const selectedDay: DistributionDay = autoInfo.day;

  // Modals
  const [isPledgeModalOpen, setIsPledgeModalOpen] = useState(false);
  const [editingPledge, setEditingPledge] = useState<Pledge | null>(null);
  const [initialItem, setInitialItem] = useState<{
    productId: string;
    productName: string;
  } | null>(null);
  const [openCustomMode, setOpenCustomMode] = useState(false);
  const [isFaqModalOpen, setIsFaqModalOpen] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [isSheetModalOpen, setIsSheetModalOpen] = useState(false);

  // Admin session token kept strictly in React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string>('');

  // Google Sheets OAuth & Bilateral Sync State (token kept strictly in memory via googleAuth.ts)
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState(false);
  const [isSheetSyncing, setIsSheetSyncing] = useState(false);
  const isPullingRef = useRef(false);
  const isMutatingRef = useRef(false);
  const stateSeqRef = useRef(0);
  const lastPollTriggerRef = useRef(0);

  // Explicit Confirmation Dialog before any mutating Google Sheet call or delete
  const [confirmSummary, setConfirmSummary] = useState<SheetConfirmSummary | null>(null);
  const pendingActionRef = useRef<(() => Promise<void>) | null>(null);
  const pendingResolveRef = useRef<((confirmed: boolean) => void) | null>(null);
  const [isConfirmSubmitting, setIsConfirmSubmitting] = useState(false);

  // Per-pledge secret ownership tokens (issued once on pledge creation; never leaked in /api/state)
  const [ownedPledgeTokens, setOwnedPledgeTokens] = useState<Record<string, string>>({});
  const [ownedRangeTokens, setOwnedRangeTokens] = useState<Record<string, string>>({});

  const showToast = useCallback((msg: string, durationMs = 3500) => {
    setSuccessToast(msg);
    window.setTimeout(() => {
      setSuccessToast((curr) => (curr === msg ? null : curr));
    }, durationMs);
  }, []);

  const applyFreshState = useCallback((nextState: DistributionState) => {
    stateSeqRef.current += 1;
    setState(nextState);
    setLoadError(null);
  }, []);

  useEffect(() => {
    const unsubscribe = initAuth((user, tokenReady) => {
      setGoogleUser(user);
      setHasGoogleToken(tokenReady);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    try {
      const storedPledges = localStorage.getItem('sadaqa_owned_pledges');
      if (storedPledges) {
        const parsed = JSON.parse(storedPledges);
        if (parsed && typeof parsed === 'object') {
          setOwnedPledgeTokens(parsed);
        }
      }
      const storedRanges = localStorage.getItem('sadaqa_owned_ranges');
      if (storedRanges) {
        const parsedRanges = JSON.parse(storedRanges);
        if (parsedRanges && typeof parsedRanges === 'object') {
          setOwnedRangeTokens(parsedRanges);
        }
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  const recordPledgeOwnership = useCallback(
    (pledgeId: string, ownerToken: string, sheetRowRefs?: { range: string }[]) => {
      if (!pledgeId || !ownerToken) return;
      setOwnedPledgeTokens((prev) => {
        const updated = { ...prev, [pledgeId]: ownerToken };
        try {
          localStorage.setItem('sadaqa_owned_pledges', JSON.stringify(updated));
        } catch {
          // Ignore storage error
        }
        return updated;
      });
      if (sheetRowRefs && sheetRowRefs.length > 0) {
        setOwnedRangeTokens((prev) => {
          const updated = { ...prev };
          for (const ref of sheetRowRefs) {
            if (ref.range) updated[ref.range.toUpperCase()] = ownerToken;
          }
          try {
            localStorage.setItem('sadaqa_owned_ranges', JSON.stringify(updated));
          } catch {
            // Ignore storage error
          }
          return updated;
        });
      }
    },
    []
  );

  const resolveOwnerTokenForPledge = useCallback(
    (pledge?: Pledge): string => {
      if (!pledge) return '';
      if (ownedPledgeTokens[pledge.id]) return ownedPledgeTokens[pledge.id];
      if (pledge.sheetRowRefs) {
        for (const ref of pledge.sheetRowRefs) {
          const tok = ownedRangeTokens[ref.range.toUpperCase()];
          if (tok) return tok;
        }
      }
      return '';
    },
    [ownedPledgeTokens, ownedRangeTokens]
  );

  const loadState = useCallback(
    async (options?: { isInitial?: boolean }) => {
      if (isMutatingRef.current && !options?.isInitial) return;
      const reqSeq = stateSeqRef.current;
      const maxAttempts = options?.isInitial ? 3 : 1;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const res = await fetch(`/api/state?day=${selectedDay}`, {
            headers: { Accept: 'application/json' },
            cache: 'no-store',
          });
          const parsed = await parseJsonResponse<DistributionState>(res);
          if (parsed.ok && parsed.data && parsed.data.distributions) {
            if (!isMutatingRef.current && reqSeq === stateSeqRef.current) {
              setState(parsed.data);
              setLoadError(null);
            }
            setIsLoading(false);
            return;
          }
        } catch {
          // Transient network error — retry below if initial
        }

        if (attempt < maxAttempts) {
          await new Promise((r) => window.setTimeout(r, 700 * attempt));
        }
      }

      if (options?.isInitial) {
        setLoadError('Impossibile caricare i dati della distribuzione. Riprova tra un istante.');
        setIsLoading(false);
      }
    },
    [selectedDay]
  );

  useEffect(() => {
    void loadState({ isInitial: true });
  }, [loadState]);

  const sheetSync = state?.settings?.sheetSync;
  const activeTabName =
    selectedDay === 'wednesday'
      ? sheetSync?.wednesdayTabName || ''
      : sheetSync?.fridayTabName || '';
  const isSheetConnectedForActiveDay = Boolean(
    sheetSync?.spreadsheetId && activeTabName
  );
  const isSheetConnected = Boolean(sheetSync?.spreadsheetId);

  // Pull live updates from Google Sheet -> Webapp (uses OAuth Bearer token when signed in, or public fallback when link-shared)
  const pullFromGoogleSheet = useCallback(
    async (silent = false) => {
      if (!sheetSync?.spreadsheetId || isPullingRef.current || isMutatingRef.current) {
        return;
      }

      const token = getAccessToken();
      const reqSeq = stateSeqRef.current;
      isPullingRef.current = true;
      if (!silent) setIsSheetSyncing(true);
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        };
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }

        const res = await fetch('/api/sheets/pull', {
          method: 'POST',
          headers,
          body: JSON.stringify({ distributionId: selectedDay, silent, force: !silent }),
        });

        const parsed = await parseJsonResponse<{
          success?: boolean;
          tokenExpired?: boolean;
          requiresAuth?: boolean;
          state?: DistributionState;
          error?: string;
        }>(res);

        if (parsed.status === 401 || parsed.data?.tokenExpired) {
          clearAccessToken();
          setHasGoogleToken(false);
          if (!silent && !parsed.data?.success) {
            throw new Error(parsed.data?.error || 'Sessione Google scaduta. Accedi nuovamente.');
          }
        }
        if (!parsed.ok || !parsed.data) {
          if (!silent) {
            throw new Error(parsed.data?.error || 'Errore durante la sincronizzazione.');
          }
          return;
        }
        if (parsed.data.state && !isMutatingRef.current && reqSeq === stateSeqRef.current) {
          applyFreshState(parsed.data.state);
        }
      } finally {
        isPullingRef.current = false;
        if (!silent) setIsSheetSyncing(false);
      }
    },
    [sheetSync?.spreadsheetId, selectedDay, applyFreshState]
  );

  // Unified, Workers-Free quota-friendly background polling:
  // - Suspends completely when tab is hidden or browser is offline
  // - Single request path: 25s Sheet pull when connected (returns full state), or 30s state refresh otherwise
  // - Immediate debounced refresh (min 4s gap) when returning to the tab
  useEffect(() => {
    const shouldPullSheet =
      isSheetConnectedForActiveDay && sheetSync?.autoSyncEnabled !== false;
    const pollIntervalMs = shouldPullSheet ? 25000 : 30000;

    const triggerRefresh = (forceNow = false) => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const now = Date.now();
      if (!forceNow && now - lastPollTriggerRef.current < 4000) return;
      lastPollTriggerRef.current = now;

      if (shouldPullSheet) {
        void pullFromGoogleSheet(true);
      } else {
        void loadState();
      }
    };

    if (shouldPullSheet) {
      triggerRefresh(true);
    }

    const timer = window.setInterval(() => {
      triggerRefresh(false);
    }, pollIntervalMs);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        triggerRefresh(false);
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [
    hasGoogleToken,
    isSheetConnectedForActiveDay,
    sheetSync?.autoSyncEnabled,
    pullFromGoogleSheet,
    loadState,
  ]);

  const productSummaries = useMemo(() => {
    if (!state) return [];
    return calculateProductSummaries(state.products, state.pledges, selectedDay);
  }, [state, selectedDay]);

  const essentialsOverview = useMemo(
    () => getEssentialsOverview(productSummaries),
    [productSummaries]
  );

  const activePledges = useMemo(() => {
    if (!state) return [];
    return state.pledges.filter((p) => p.distributionId === selectedDay);
  }, [state, selectedDay]);

  const ownedPledgeIds = useMemo(() => {
    return activePledges
      .filter((p) => Boolean(adminToken) || Boolean(resolveOwnerTokenForPledge(p)))
      .map((p) => p.id);
  }, [activePledges, adminToken, resolveOwnerTokenForPledge]);

  const pendingForActiveDay = useMemo(
    () => activePledges.filter((p) => p.pendingSheetSync),
    [activePledges]
  );

  const activeDistributionInfo = state?.distributions[selectedDay];

  const requestUserConfirmation = (
    summary: SheetConfirmSummary,
    action: () => Promise<void>
  ): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setConfirmSummary(summary);
      pendingActionRef.current = action;
      pendingResolveRef.current = resolve;
    });
  };

  // Google Auth handlers
  const handleGoogleSignIn = async () => {
    const session = await googleSignIn();
    setGoogleUser(session.user);
    setHasGoogleToken(true);
    if (sheetSync?.spreadsheetId) {
      window.setTimeout(() => {
        void pullFromGoogleSheet(true);
      }, 200);
    }
  };

  const handleGoogleSignOut = async () => {
    await googleSignOut();
    setGoogleUser(null);
    setHasGoogleToken(false);
    showToast('Account Google disconnesso.');
  };

  const handleInspectSheet = async (urlOrId: string) => {
    const token = getAccessToken();
    if (!token) {
      throw new Error('Accedi prima con Google.');
    }
    if (!adminToken) {
      throw new Error('Accedi prima ad Area Admin per configurare il Google Sheet.');
    }
    const res = await fetch('/api/sheets/inspect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'x-admin-auth': adminToken,
      },
      body: JSON.stringify({ spreadsheetUrlOrId: urlOrId }),
    });
    const parsed = await parseJsonResponse<any>(res);
    if (parsed.status === 401 && parsed.data?.error?.toLowerCase().includes('google')) {
      clearAccessToken();
      setHasGoogleToken(false);
    }
    if (!parsed.ok || !parsed.data) {
      throw new Error(parsed.data?.error || 'Impossibile leggere il Google Sheet.');
    }
    return parsed.data;
  };

  const handleSaveSheetConfig = async (config: {
    spreadsheetId: string;
    spreadsheetTitle: string;
    wednesdayTabName: string;
    fridayTabName: string;
    autoSyncEnabled: boolean;
  }) => {
    if (!adminToken) {
      throw new Error('Accedi prima ad Area Admin per salvare la configurazione.');
    }
    const res = await fetch('/api/sheets/config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-admin-auth': adminToken,
      },
      body: JSON.stringify(config),
    });
    const parsed = await parseJsonResponse<{ state?: DistributionState; error?: string }>(res);
    if (parsed.status === 401) {
      setAdminToken('');
    }
    if (!parsed.ok || !parsed.data) {
      throw new Error(parsed.data?.error || 'Errore nel salvataggio della configurazione.');
    }
    if (parsed.data.state) applyFreshState(parsed.data.state);

    const token = getAccessToken();
    const pullHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (token) pullHeaders.Authorization = `Bearer ${token}`;

    const pullRes = await fetch('/api/sheets/pull', {
      method: 'POST',
      headers: pullHeaders,
      body: JSON.stringify({ force: true }),
    });
    const pullParsed = await parseJsonResponse<{ state?: DistributionState }>(pullRes);
    if (pullParsed.ok && pullParsed.data?.state) {
      applyFreshState(pullParsed.data.state);
    }
  };

  const handleDisconnectSheet = async () => {
    if (!adminToken) {
      throw new Error('Accedi prima ad Area Admin per scollegare il Google Sheet.');
    }
    const res = await fetch('/api/sheets/config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-admin-auth': adminToken,
      },
      body: JSON.stringify({ disconnect: true }),
    });
    const parsed = await parseJsonResponse<{ state?: DistributionState }>(res);
    if (parsed.status === 401) {
      setAdminToken('');
    }
    if (parsed.ok && parsed.data?.state) {
      applyFreshState(parsed.data.state);
    }
  };

  const handleOpenPledge = () => {
    setEditingPledge(null);
    setInitialItem(null);
    setOpenCustomMode(false);
    setIsPledgeModalOpen(true);
  };

  const handleOpenCustomPledge = () => {
    setEditingPledge(null);
    setInitialItem(null);
    setOpenCustomMode(true);
    setIsPledgeModalOpen(true);
  };

  const handleOpenPledgeWithItem = (productId: string, productName: string) => {
    setEditingPledge(null);
    setInitialItem({ productId, productName });
    setOpenCustomMode(false);
    setIsPledgeModalOpen(true);
  };

  const handleEditPledge = (pledge: Pledge) => {
    setEditingPledge(pledge);
    setInitialItem(null);
    setOpenCustomMode(false);
    setIsPledgeModalOpen(true);
  };

  const handleChangeView = (view: ActiveView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const executeLocalSavePledge = async (pledgeData: PledgeSavePayload) => {
    const isEdit = Boolean(pledgeData.id);
    const url = isEdit ? `/api/pledge/${pledgeData.id}` : '/api/pledge';
    const method = isEdit ? 'PUT' : 'POST';

    const targetPledge = pledgeData.id
      ? state?.pledges.find((p) => p.id === pledgeData.id)
      : undefined;
    const ownerToken = resolveOwnerTokenForPledge(targetPledge);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (ownerToken) headers['x-pledge-token'] = ownerToken;
    if (adminToken) headers['x-admin-auth'] = adminToken;

    isMutatingRef.current = true;
    try {
      const res = await fetch(url, {
        method,
        headers,
        body: JSON.stringify({ ...pledgeData, userToken: ownerToken || undefined }),
      });

      const parsed = await parseJsonResponse<{
        pledge?: Pledge;
        ownerToken?: string;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data) {
        throw new Error(parsed.data?.error || 'Errore nel salvataggio');
      }

      if (parsed.data.pledge?.id && parsed.data.ownerToken) {
        recordPledgeOwnership(
          parsed.data.pledge.id,
          parsed.data.ownerToken,
          parsed.data.pledge.sheetRowRefs
        );
      }
    } finally {
      isMutatingRef.current = false;
    }

    await loadState();
    showToast(
      isEdit
        ? 'Impegno aggiornato con successo!'
        : 'Jazak Allahu Khairan! Il tuo contributo è stato registrato.'
    );
  };

  const handleSavePledge = async (pledgeData: PledgeSavePayload): Promise<boolean> => {
    const googleToken = getAccessToken();

    // If bilateral Google Sheets sync is active with a signed-in Google account,
    // ask explicit user confirmation before writing/updating cells on the Google Sheet.
    if (isSheetConnectedForActiveDay && googleToken && sheetSync) {
      const isEdit = Boolean(pledgeData.id);
      const displayName = pledgeData.isAnonymous ? 'Volontario anonimo' : pledgeData.volunteerName;
      const changes = pledgeData.items.map(
        (it) => `${displayName}: ${it.quantity} ${it.productName}`
      );

      return requestUserConfirmation(
        {
          title: isEdit
            ? 'Conferma modifica su Google Sheet'
            : 'Conferma scrittura su Google Sheet',
          description: isEdit
            ? 'Le tue modifiche verranno salvate nell’app e aggiornate direttamente nelle celle del Google Sheet condiviso.'
            : 'Il tuo contributo verrà salvato nell’app e aggiunto automaticamente nelle prime righe libere del Google Sheet condiviso.',
          spreadsheetTitle: sheetSync.spreadsheetTitle || 'Google Sheet Team Sadaqa',
          tabName: activeTabName,
          changes,
          confirmLabel: 'Conferma e aggiorna Sheet',
          variant: 'default',
        },
        async () => {
          const currentToken = getAccessToken();
          if (!currentToken) {
            throw new Error('Sessione Google scaduta. Riconnetti il tuo account Google.');
          }

          const targetPledge = pledgeData.id
            ? state?.pledges.find((p) => p.id === pledgeData.id)
            : undefined;
          const ownerToken = resolveOwnerTokenForPledge(targetPledge);

          const endpoint = isEdit
            ? `/api/sheets/update-pledge/${pledgeData.id}`
            : '/api/sheets/push-pledge';
          const method = isEdit ? 'PUT' : 'POST';

          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${currentToken}`,
          };
          if (ownerToken) headers['x-pledge-token'] = ownerToken;
          if (adminToken) headers['x-admin-auth'] = adminToken;

          isMutatingRef.current = true;
          try {
            const res = await fetch(endpoint, {
              method,
              headers,
              body: JSON.stringify({ ...pledgeData, userToken: ownerToken || undefined }),
            });

            const parsed = await parseJsonResponse<{
              pledge?: Pledge;
              ownerToken?: string;
              state?: DistributionState;
              error?: string;
            }>(res);
            if (parsed.status === 401) {
              clearAccessToken();
              setHasGoogleToken(false);
            }
            if (!parsed.ok || !parsed.data) {
              throw new Error(parsed.data?.error || 'Errore durante la scrittura sul Google Sheet.');
            }

            if (parsed.data.pledge?.id && parsed.data.ownerToken) {
              recordPledgeOwnership(
                parsed.data.pledge.id,
                parsed.data.ownerToken,
                parsed.data.pledge.sheetRowRefs
              );
            }
            if (parsed.data.state) {
              applyFreshState(parsed.data.state);
            }
          } finally {
            isMutatingRef.current = false;
          }

          showToast(
            isEdit
              ? 'Impegno aggiornato anche sul Google Sheet!'
              : 'Jazak Allahu Khairan! Contributo salvato e sincronizzato sul Google Sheet.'
          );
        }
      );
    }

    // Standard zero-login volunteer flow (< 30 seconds)
    await executeLocalSavePledge(pledgeData);
    return true;
  };

  const handleDeletePledge = async (pledgeId: string) => {
    const targetPledge = state?.pledges.find((p) => p.id === pledgeId);
    const googleToken = getAccessToken();
    const shouldSyncSheet = Boolean(
      isSheetConnectedForActiveDay && googleToken && sheetSync
    );

    const changes = targetPledge
      ? targetPledge.items
          .filter((it) => it.productId !== 'presence-only')
          .map(
            (it) =>
              `Rimuovi ${targetPledge.isAnonymous ? 'Volontario anonimo' : targetPledge.volunteerName}: ${it.quantity} ${it.productName}`
          )
      : ['Rimuovi contributo selezionato'];

    await requestUserConfirmation(
      {
        title: shouldSyncSheet
          ? 'Conferma rimozione da Google Sheet'
          : 'Conferma annullamento contributo',
        description: shouldSyncSheet
          ? 'Questa azione rimuoverà il contributo dall’app e svuoterà le celle corrispondenti sul Google Sheet condiviso.'
          : 'Vuoi rimuovere il tuo contributo dalla distribuzione?',
        spreadsheetTitle: shouldSyncSheet
          ? sheetSync?.spreadsheetTitle || 'Google Sheet Team Sadaqa'
          : 'Team Sadaqa Milano',
        tabName: shouldSyncSheet
          ? activeTabName
          : activeDistributionInfo?.fullTitle || 'Distribuzione',
        changes: changes.length > 0 ? changes : ['Rimuovi presenza registrata'],
        confirmLabel: shouldSyncSheet ? 'Conferma e rimuovi dal Sheet' : 'Conferma rimozione',
        variant: 'danger',
      },
      async () => {
        const ownerToken = resolveOwnerTokenForPledge(targetPledge);
        isMutatingRef.current = true;
        try {
          if (shouldSyncSheet) {
            const gToken = getAccessToken();
            if (!gToken) {
              throw new Error('Sessione Google scaduta. Riconnetti il tuo account Google.');
            }
            const headers: Record<string, string> = {
              Accept: 'application/json',
              Authorization: `Bearer ${gToken}`,
            };
            if (ownerToken) headers['x-pledge-token'] = ownerToken;
            if (adminToken) headers['x-admin-auth'] = adminToken;

            const res = await fetch(`/api/sheets/delete-pledge/${pledgeId}`, {
              method: 'DELETE',
              headers,
            });
            const parsed = await parseJsonResponse<{ state?: DistributionState; error?: string }>(res);
            if (parsed.status === 401) {
              clearAccessToken();
              setHasGoogleToken(false);
            }
            if (!parsed.ok || !parsed.data) {
              throw new Error(parsed.data?.error || 'Errore durante la cancellazione dal Google Sheet.');
            }
            if (parsed.data.state) applyFreshState(parsed.data.state);
            showToast('Contributo rimosso anche dal Google Sheet.');
          } else {
            const headers: Record<string, string> = { Accept: 'application/json' };
            if (ownerToken) headers['x-pledge-token'] = ownerToken;
            if (adminToken) headers['x-admin-auth'] = adminToken;

            const res = await fetch(`/api/pledge/${pledgeId}`, {
              method: 'DELETE',
              headers,
            });
            const parsed = await parseJsonResponse<{ error?: string }>(res);
            if (!parsed.ok) {
              throw new Error(parsed.data?.error || 'Errore durante la cancellazione.');
            }
          }
        } finally {
          isMutatingRef.current = false;
        }
        if (!shouldSyncSheet) {
          await loadState();
          showToast('Contributo rimosso.');
        }
      }
    );
  };

  const handleRequestPushPending = () => {
    if (!sheetSync || !activeTabName || pendingForActiveDay.length === 0) return;
    const changes = pendingForActiveDay.flatMap((p) =>
      p.items.map(
        (it) =>
          `${p.isAnonymous ? 'Volontario anonimo' : p.volunteerName}: ${it.quantity} ${it.productName}`
      )
    );

    void requestUserConfirmation(
      {
        title: 'Invia adesioni in sospeso al Google Sheet',
        description: `Stai per scrivere ${pendingForActiveDay.length} ${
          pendingForActiveDay.length === 1 ? 'adesione registrata' : 'adesioni registrate'
        } dalla webapp nelle prime righe libere del Google Sheet.`,
        spreadsheetTitle: sheetSync.spreadsheetTitle || 'Google Sheet Team Sadaqa',
        tabName: activeTabName,
        changes,
        confirmLabel: 'Conferma e invia al Sheet',
        variant: 'default',
      },
      async () => {
        const gToken = getAccessToken();
        if (!gToken) {
          throw new Error('Accedi prima con Google.');
        }
        isMutatingRef.current = true;
        try {
          const res = await fetch('/api/sheets/push-pending', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              Authorization: `Bearer ${gToken}`,
            },
            body: JSON.stringify({ distributionId: selectedDay }),
          });
          const parsed = await parseJsonResponse<{
            pushedCount?: number;
            state?: DistributionState;
            error?: string;
          }>(res);
          if (parsed.status === 401) {
            clearAccessToken();
            setHasGoogleToken(false);
          }
          if (!parsed.ok || !parsed.data) {
            throw new Error(parsed.data?.error || 'Impossibile inviare le adesioni al Google Sheet.');
          }
          if (parsed.data.state) applyFreshState(parsed.data.state);
          const count = parsed.data.pushedCount || 0;
          showToast(
            `${count} ${count === 1 ? 'adesione inviata' : 'adesioni inviate'} al Google Sheet!`
          );
        } finally {
          isMutatingRef.current = false;
        }
      }
    );
  };

  const handleConfirmDialogProceed = async () => {
    const action = pendingActionRef.current;
    const resolve = pendingResolveRef.current;
    if (!action) return;
    setIsConfirmSubmitting(true);
    try {
      await action();
      setConfirmSummary(null);
      pendingActionRef.current = null;
      pendingResolveRef.current = null;
      resolve?.(true);
    } catch (err: any) {
      showToast(err?.message || 'Operazione non completata.', 4500);
      setConfirmSummary(null);
      pendingActionRef.current = null;
      pendingResolveRef.current = null;
      resolve?.(false);
    } finally {
      setIsConfirmSubmitting(false);
    }
  };

  const handleConfirmDialogCancel = () => {
    const resolve = pendingResolveRef.current;
    setConfirmSummary(null);
    pendingActionRef.current = null;
    pendingResolveRef.current = null;
    resolve?.(false);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF9F5] p-4 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#14532D]/30 border-t-[#14532D] animate-spin mb-3" />
        <p className="font-bold text-stone-800 text-xs">Team Sadaqa...</p>
      </div>
    );
  }

  if (!state || !activeDistributionInfo) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF9F5] p-6 text-center">
        <div className="max-w-sm w-full bg-white border border-[#EAE4D7] rounded-3xl p-6 shadow-xs space-y-4">
          <div className="w-11 h-11 rounded-full bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h1 className="text-base font-extrabold text-stone-900">Connessione momentaneamente non disponibile</h1>
            <p className="text-xs text-stone-500">
              {loadError || 'Il server si sta avviando. Tocca Riprova per ricaricare i dati.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsLoading(true);
              void loadState({ isInitial: true });
            }}
            className="w-full min-h-[44px] py-2.5 px-5 rounded-full bg-[#14532D] hover:bg-[#0F3F22] text-white font-bold text-xs cursor-pointer"
          >
            Riprova
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F5EF] text-[#1C1814] selection:bg-[#F3E5AB]">
      {/* 1. CLEAN TOP BAR */}
      <Header
        settings={state.settings}
        currentDayTitle={activeDistributionInfo.fullTitle}
        activeView={activeView}
        onChangeView={handleChangeView}
        onOpenFaq={() => setIsFaqModalOpen(true)}
        onOpenAdmin={() => setIsAdminModalOpen(true)}
        onOpenSheetSync={() => setIsSheetModalOpen(true)}
        isSheetConnected={isSheetConnected}
        volunteerCount={activePledges.length}
      />

      {/* 2. AUTHENTIC QURANIC VERSE STRIP */}
      <QuranBanner verses={state.verses} />

      {/* Subtle actionable banner ONLY when Google Sheet is connected and there are pending writes to push */}
      {isSheetConnectedForActiveDay && hasGoogleToken && pendingForActiveDay.length > 0 && (
        <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 pt-3">
          <div className="p-3 bg-[#EEF6F1] border border-[#14532D]/25 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#14532D]">
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>
                {pendingForActiveDay.length}{' '}
                {pendingForActiveDay.length === 1
                  ? 'adesione dalla webapp pronta'
                  : 'adesioni dalla webapp pronte'}{' '}
                da sincronizzare su Google Sheet ({activeTabName})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRequestPushPending}
                className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#14532D] hover:bg-[#0F3F22] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Invia al Foglio</span>
              </button>
              <button
                type="button"
                onClick={() => void pullFromGoogleSheet(false)}
                disabled={isSheetSyncing}
                aria-label="Aggiorna dal Google Sheet"
                className="min-h-[38px] min-w-[38px] rounded-full bg-white border border-[#14532D]/20 text-[#14532D] hover:bg-[#FAF9F5] flex items-center justify-center cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSheetSyncing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {successToast && (
        <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 pt-3">
          <div className="p-3 bg-white border border-[#14532D]/35 text-stone-900 rounded-2xl shadow-[0_4px_16px_rgba(20,83,45,0.12)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
              <CheckCircle className="w-4 h-4 text-[#15803D] shrink-0" />
              <span>{successToast}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessToast(null)}
              aria-label="Chiudi notifica"
              className="text-stone-400 hover:text-stone-800 p-1 text-base font-bold cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* 3. MAIN CONTENT */}
      {activeView === 'home' ? (
        <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-4 space-y-4 pb-28">
          {/* TOP ROW: Beloved Emerald Hero Card + Tablo-style Participants Progress Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-7 flex flex-col">
              <AutoDistributionCard
                distributionInfo={activeDistributionInfo}
                formattedDate={autoInfo.formattedDate}
                isToday={autoInfo.isToday}
                volunteerCount={activePledges.length}
              />
            </div>

            <div className="lg:col-span-5 flex flex-col">
              <ParticipantsSummaryCard
                pledges={activePledges}
                summaries={productSummaries}
                ownedPledgeIds={ownedPledgeIds}
                onOpenParticipants={() => handleChangeView('participants')}
                onOpenPledge={handleOpenPledge}
              />
            </div>
          </div>

          {/* BODY ROW: Essentials & Other Foods (Left) + Team Sadaqa Support & Indicazioni Map (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 space-y-4">
              <EssentialsGrid
                summaries={productSummaries}
                pledges={activePledges}
                onOpenPledgeWithItem={handleOpenPledgeWithItem}
              />

              <ProdottiRimanentiCard
                summaries={productSummaries}
                pledges={activePledges}
                onOpenPledgeWithItem={handleOpenPledgeWithItem}
                onOpenCustomItem={handleOpenCustomPledge}
              />
            </div>

            <div className="lg:col-span-5 space-y-4">
              <OrganizationAndDirectionsCard
                distributionInfo={activeDistributionInfo}
                whatsappPhone={state.settings.whatsappPhone}
                onOpenFaq={() => setIsFaqModalOpen(true)}
              />
            </div>
          </div>
        </main>
      ) : (
        <main className="flex-1 max-w-2xl mx-auto w-full px-4 sm:px-6 py-4 pb-28">
          <ParticipantsScreen
            pledges={activePledges}
            products={state.products}
            distributionTitle={activeDistributionInfo.fullTitle}
            formattedDate={autoInfo.formattedDate}
            ownedPledgeIds={ownedPledgeIds}
            onBack={() => handleChangeView('home')}
            onEditPledge={handleEditPledge}
            onDeletePledge={handleDeletePledge}
            onOpenPledge={handleOpenPledge}
          />
        </main>
      )}

      {/* 4. TABLO-INSPIRED STICKY BOTTOM BAR */}
      <FooterBar
        volunteerCount={activePledges.length}
        ctaSubtext={essentialsOverview.ctaSubtext}
        isParticipantsOpen={activeView === 'participants'}
        onToggleParticipants={() =>
          handleChangeView(activeView === 'participants' ? 'home' : 'participants')
        }
        onOpenPledge={handleOpenPledge}
      />

      {/* MODAL 1: FLUID PLEDGE MODAL (< 30 sec flow) */}
      <PledgeModal
        isOpen={isPledgeModalOpen}
        onClose={() => setIsPledgeModalOpen(false)}
        distributionDay={selectedDay}
        distributionTitle={activeDistributionInfo.fullTitle}
        products={state.products}
        editingPledge={editingPledge}
        initialItem={initialItem}
        openCustomMode={openCustomMode}
        onSavePledge={handleSavePledge}
        onDeletePledge={handleDeletePledge}
      />

      {/* MODAL 2: FAQ & VIDEO GUIDE */}
      <HelpAndFaqModal
        isOpen={isFaqModalOpen}
        onClose={() => setIsFaqModalOpen(false)}
        whatsappPhone={state.settings.whatsappPhone}
        videoGuideUrl={state.settings.videoGuideUrl}
        currentDayTitle={activeDistributionInfo.fullTitle}
      />

      {/* MODAL 3: PROTECTED ADMIN PANEL */}
      <AdminModal
        isOpen={isAdminModalOpen}
        onClose={() => setIsAdminModalOpen(false)}
        onStateRefresh={async () => {
          await loadState();
        }}
        onOpenSheetSync={() => setIsSheetModalOpen(true)}
        currentDay={selectedDay}
        distributions={state.distributions}
        adminToken={adminToken}
        onAdminTokenChange={setAdminToken}
      />

      {/* MODAL 4: BILATERAL GOOGLE SHEETS SYNC */}
      <SheetSyncModal
        isOpen={isSheetModalOpen}
        onClose={() => setIsSheetModalOpen(false)}
        googleUser={googleUser}
        hasGoogleToken={hasGoogleToken}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleSignOut={handleGoogleSignOut}
        sheetSync={sheetSync}
        activeDay={selectedDay}
        pendingCount={pendingForActiveDay.length}
        isSyncing={isSheetSyncing}
        onInspectSheet={handleInspectSheet}
        onSaveConfig={handleSaveSheetConfig}
        onDisconnectSheet={handleDisconnectSheet}
        onPullNow={() => pullFromGoogleSheet(false)}
        onRequestPushPending={handleRequestPushPending}
        isAdminAuthenticated={Boolean(adminToken)}
        onOpenAdmin={() => {
          setIsSheetModalOpen(false);
          setIsAdminModalOpen(true);
        }}
      />

      {/* MODAL 5: EXPLICIT USER CONFIRMATION BEFORE MUTATING GOOGLE SHEETS */}
      <SheetConfirmDialog
        isOpen={Boolean(confirmSummary)}
        summary={confirmSummary}
        isSubmitting={isConfirmSubmitting}
        onConfirm={handleConfirmDialogProceed}
        onCancel={handleConfirmDialogCancel}
      />
    </div>
  );
}

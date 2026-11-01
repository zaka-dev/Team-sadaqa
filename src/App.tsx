/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { CheckCircle } from 'lucide-react';
import {
  DistributionDay,
  DistributionState,
  Pledge,
  PledgeItem,
} from './types/index.ts';
import { calculateProductSummaries, getAutoDistribution } from './utils/distributionLogic.ts';
import { Header, ActiveView } from './components/Header.tsx';
import { QuranBanner } from './components/QuranBanner.tsx';
import { AutoDistributionCard } from './components/AutoDistributionCard.tsx';
import { EssentialsGrid } from './components/EssentialsGrid.tsx';
import { RestoDellaSpesaCard } from './components/RestoDellaSpesaCard.tsx';
import { ProdottiRimanentiCard } from './components/ProdottiRimanentiCard.tsx';
import { PledgeModal } from './components/PledgeModal.tsx';
import { HelpAndFaqModal } from './components/HelpAndFaqModal.tsx';
import { AdminModal } from './components/AdminModal.tsx';
import { FooterBar } from './components/FooterBar.tsx';

export default function App() {
  const [state, setState] = useState<DistributionState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const restoDellaSpesaRef = useRef<HTMLDivElement>(null);

  // Compute automatic distribution day without manual switcher
  const autoInfo = useMemo(() => getAutoDistribution(new Date()), []);
  const selectedDay: DistributionDay = autoInfo.day;

  // Modals
  const [isPledgeModalOpen, setIsPledgeModalOpen] = useState(false);
  const [editingPledge, setEditingPledge] = useState<Pledge | null>(null);
  const [initialItem, setInitialItem] = useState<{ productId: string; productName: string } | null>(null);
  const [isFaqModalOpen, setIsFaqModalOpen] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);

  // User tokens from localStorage to allow editing own pledges
  const [userTokens, setUserTokens] = useState<string[]>([]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('sadaqa_user_tokens');
      if (stored) {
        setUserTokens(JSON.parse(stored));
      } else {
        const initial = ['demo-token-zakariya'];
        setUserTokens(initial);
        localStorage.setItem('sadaqa_user_tokens', JSON.stringify(initial));
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  const saveUserToken = useCallback((token: string) => {
    setUserTokens((prev) => {
      if (prev.includes(token)) return prev;
      const updated = [...prev, token];
      try {
        localStorage.setItem('sadaqa_user_tokens', JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }
      return updated;
    });
  }, []);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (res.ok) {
        const data: DistributionState = await res.json();
        setState(data);
      }
    } catch (err) {
      console.error('Failed to load state:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const productSummaries = useMemo(() => {
    if (!state) return [];
    return calculateProductSummaries(state.products, state.pledges, selectedDay);
  }, [state, selectedDay]);

  const activePledges = useMemo(() => {
    if (!state) return [];
    return state.pledges.filter((p) => p.distributionId === selectedDay);
  }, [state, selectedDay]);

  const activeDistributionInfo = state?.distributions[selectedDay];

  const userPledgesCount = useMemo(() => {
    return activePledges.filter((p) => p.userToken && userTokens.includes(p.userToken)).length;
  }, [activePledges, userTokens]);

  const handleOpenPledge = () => {
    setEditingPledge(null);
    setInitialItem(null);
    setIsPledgeModalOpen(true);
  };

  const handleOpenPledgeWithItem = (productId: string, productName: string) => {
    setEditingPledge(null);
    setInitialItem({ productId, productName });
    setIsPledgeModalOpen(true);
  };

  const handleEditPledge = (pledge: Pledge) => {
    setEditingPledge(pledge);
    setInitialItem(null);
    setIsPledgeModalOpen(true);
  };

  const handleScrollToRegistrations = () => {
    restoDellaSpesaRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSavePledge = async (pledgeData: {
    id?: string;
    distributionId: DistributionDay;
    volunteerName: string;
    isAnonymous: boolean;
    items: PledgeItem[];
    notes?: string;
    volunteerId?: string;
  }) => {
    const isEdit = Boolean(pledgeData.id);
    const url = isEdit ? `/api/pledge/${pledgeData.id}` : '/api/pledge';
    const method = isEdit ? 'PUT' : 'POST';

    let token = userTokens[0];
    if (!token) {
      token = 'token-' + Math.random().toString(36).substr(2, 9);
      saveUserToken(token);
    }

    const payload = {
      ...pledgeData,
      userToken: token,
    };

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Errore nel salvataggio');
    }

    if (data.pledge?.userToken) {
      saveUserToken(data.pledge.userToken);
    }

    await loadState();

    setSuccessToast(
      isEdit
        ? 'Impegno aggiornato con successo!'
        : 'Jazak Allahu Khairan! Il tuo contributo è stato registrato.'
    );
    setTimeout(() => setSuccessToast(null), 3500);
  };

  const handleDeletePledge = async (pledgeId: string) => {
    const token = userTokens[0] || '';
    const res = await fetch(`/api/pledge/${pledgeId}?userToken=${encodeURIComponent(token)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const data = await res.json();
      alert(data.error || 'Errore durante la cancellazione.');
      return;
    }
    await loadState();
    setSuccessToast('Contributo rimosso.');
    setTimeout(() => setSuccessToast(null), 2500);
  };

  if (isLoading || !state || !activeDistributionInfo) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF9F5] p-4 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#14532D]/30 border-t-[#14532D] animate-spin mb-3" />
        <p className="font-bold text-stone-800 text-xs">Team Sadaqa...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F5EF] text-[#1C1814] selection:bg-[#E8F5EE]">
      {/* 1. TOP HEADER WITH LOGO & MENU */}
      <Header
        settings={state.settings}
        currentDayTitle={activeDistributionInfo.fullTitle}
        activeView={activeView}
        onChangeView={setActiveView}
        onOpenFaq={() => setIsFaqModalOpen(true)}
        onOpenAdmin={() => setIsAdminModalOpen(true)}
        volunteerCount={activePledges.length}
      />

      {/* 2. AUTHENTIC QURANIC VERSE BANNER */}
      <QuranBanner verses={state.verses} />

      {/* Success Notification Toast */}
      {successToast && (
        <div className="max-w-xl mx-auto w-full px-4 pt-2">
          <div className="p-3 bg-white border border-[#14532D]/40 text-stone-900 rounded-xl shadow-[0_4px_16px_rgba(20,83,45,0.15)] flex items-center justify-between gap-3 animate-in fade-in duration-150">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <CheckCircle className="w-4 h-4 text-[#15803D] shrink-0" />
              <span>{successToast}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessToast(null)}
              className="text-stone-400 hover:text-stone-800 p-1 text-sm font-bold cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* 3. MAIN UNIFIED FEED */}
      <main className="flex-1 max-w-xl mx-auto w-full px-3.5 sm:px-6 py-3.5 space-y-3 pb-28">
        {/* HERO CARD: Emerald Card with Milan Duomo Silhouette & 4-Grid Logistics */}
        <AutoDistributionCard
          distributionInfo={activeDistributionInfo}
          formattedDate={autoInfo.formattedDate}
          isToday={autoInfo.isToday}
          volunteerCount={activePledges.length}
        />

        {/* CARD 1: ESSENZIALI (Pane, Affettati, Formaggio with Progress Bars) */}
        <EssentialsGrid
          summaries={productSummaries}
          pledges={activePledges}
          onOpenPledgeWithItem={handleOpenPledgeWithItem}
        />

        {/* CARD 2: RESTO DELLA SPESA & TABELLA PARTECIPANTI REGISTRATI */}
        <div ref={restoDellaSpesaRef}>
          <RestoDellaSpesaCard
            pledges={activePledges}
            userTokens={userTokens}
            onOpenPledge={handleOpenPledge}
            onEditPledge={handleEditPledge}
            onDeletePledge={handleDeletePledge}
          />
        </div>

        {/* CARD 3: PRODOTTI NON IN LISTA / ALTRI CIBI CON BADGE QUANTITA' RIMANENTE */}
        <ProdottiRimanentiCard
          summaries={productSummaries}
          onOpenPledgeWithItem={handleOpenPledgeWithItem}
          onOpenCustomItem={handleOpenPledge}
        />
      </main>

      {/* 4. PERMANENT STICKY BOTTOM ACTION BAR */}
      <FooterBar
        whatsappPhone={state.settings.whatsappPhone}
        currentDayTitle={activeDistributionInfo.fullTitle}
        volunteerCount={activePledges.length}
        userPledgeCount={userPledgesCount}
        onOpenPledge={handleOpenPledge}
        onOpenFaq={() => setIsFaqModalOpen(true)}
        onScrollToRegistrations={handleScrollToRegistrations}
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
        onStateRefresh={loadState}
        currentDay={selectedDay}
        distributions={state.distributions}
      />
    </div>
  );
}

import React, { useState } from 'react';
import {
  Shield,
  HelpCircle,
  MessageCircle,
  Menu,
  X,
  Users,
  Home,
  ChevronRight,
  FileSpreadsheet,
} from 'lucide-react';
import { AppSettings } from '../types/index.ts';
import { buildWhatsAppUrl } from '../utils/distributionLogic.ts';

export type ActiveView = 'home' | 'participants';

interface HeaderProps {
  settings: AppSettings;
  currentDayTitle: string;
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  onOpenFaq: () => void;
  onOpenAdmin: () => void;
  onOpenSheetSync: () => void;
  isSheetConnected: boolean;
  volunteerCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  currentDayTitle,
  activeView,
  onChangeView,
  onOpenFaq,
  onOpenAdmin,
  onOpenSheetSync,
  isSheetConnected,
  volunteerCount,
}) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const whatsappUrl = buildWhatsAppUrl(settings.whatsappPhone, currentDayTitle);

  const handleSelectView = (view: ActiveView) => {
    onChangeView(view);
    setIsDrawerOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 h-14 bg-white/95 backdrop-blur-md border-b border-[#EFE9DF] px-4 sm:px-6 flex items-center">
        <div className="max-w-5xl mx-auto w-full flex items-center justify-between gap-4">
          {/* Zone 1: Clean Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleSelectView('home')}
            className="flex items-center gap-2.5 text-left cursor-pointer group shrink-0"
          >
            <div className="w-9 h-9 rounded-full overflow-hidden bg-white border border-[#DFBD69]/50 flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/logo_d02f893a.jpg"
                alt="Team Sadaqa Milano"
                className="w-full h-full object-contain p-0.5"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            </div>
            <span className="font-extrabold text-[#1A1816] tracking-tight text-base sm:text-lg whitespace-nowrap group-hover:text-[#14532D] transition-colors">
              Team Sadaqa
            </span>
          </button>

          {/* Zone 2: Minimal desktop primary navigation (only core views) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600">
            <button
              type="button"
              onClick={() => handleSelectView('home')}
              className={`hover:text-stone-900 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeView === 'home' ? 'text-[#14532D] font-bold' : ''
              }`}
            >
              Distribuzione
            </button>
            <button
              type="button"
              onClick={() => handleSelectView('participants')}
              className={`hover:text-stone-900 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeView === 'participants' ? 'text-[#14532D] font-bold' : ''
              }`}
            >
              Partecipanti ({volunteerCount})
            </button>
          </nav>

          {/* Zone 3: Circular Google Sheet icon + Hamburger menu */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSheetSync}
              aria-label="Sincronizzazione Google Sheet"
              title={isSheetConnected ? 'Google Sheet sincronizzato' : 'Collega Google Sheet'}
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                isSheetConnected
                  ? 'bg-[#EEF6F1] hover:bg-[#E1F0E7] border-[#14532D]/25 text-[#14532D]'
                  : 'bg-[#FAF9F5] hover:bg-[#F2ECE0] border-[#EAE4D7] text-stone-700'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              aria-label="Apri menu"
              className="w-10 h-10 rounded-full bg-[#FAF9F5] hover:bg-[#F2ECE0] border border-[#EAE4D7] flex items-center justify-center text-stone-700 transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5 text-[#14532D]" />
            </button>
          </div>
        </div>
      </header>

      {/* Slide-out Navigation Drawer (Menu a Panino) */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-50 overflow-hidden bg-stone-900/40 backdrop-blur-xs flex justify-end animate-in fade-in duration-200"
          onClick={() => setIsDrawerOpen(false)}
        >
          <div
            className="bg-white w-full max-w-sm h-full shadow-2xl border-l border-[#EAE3D4] flex flex-col p-5 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between pb-4 border-b border-[#EFE9DF]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#FAF5E8] border border-[#DFBD69]/40 flex items-center justify-center">
                  <img
                    src="/assets/aistudio/logo_d02f893a.jpg"
                    alt="Logo"
                    className="w-7 h-7 object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <span className="font-bold text-stone-900 text-sm">
                  Team Sadaqa Milano
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                aria-label="Chiudi menu"
                className="w-10 h-10 rounded-full hover:bg-stone-100 text-stone-500 hover:text-stone-900 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation links */}
            <div className="py-4 space-y-1.5 flex-1">
              <button
                type="button"
                onClick={() => handleSelectView('home')}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl text-left font-bold text-sm transition-all cursor-pointer ${
                  activeView === 'home'
                    ? 'bg-[#EEF6F1] text-[#14532D]'
                    : 'text-stone-700 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Home className="w-4 h-4 text-[#14532D]" />
                  <div>
                    <span className="block leading-tight">Distribuzione della settimana</span>
                    <span className="text-xs font-normal text-stone-500">
                      Essenziali, altri alimenti e mappa
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-400" />
              </button>

              <button
                type="button"
                onClick={() => handleSelectView('participants')}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl text-left font-bold text-sm transition-all cursor-pointer ${
                  activeView === 'participants'
                    ? 'bg-[#EEF6F1] text-[#14532D]'
                    : 'text-stone-700 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Users className="w-4 h-4 text-[#14532D]" />
                  <div>
                    <span className="block leading-tight">Partecipanti</span>
                    <span className="text-xs font-normal text-stone-500">
                      {volunteerCount} volontari registrati
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-400" />
              </button>

              <div className="pt-4 border-t border-[#EFE9DF] mt-4 space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenSheetSync();
                  }}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-[#EEF6F1]/70 hover:bg-[#E3F1E9] border border-[#14532D]/15 text-[#14532D] text-sm font-bold transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <FileSpreadsheet className="w-4 h-4 text-[#14532D]" />
                    <div className="text-left">
                      <span className="block leading-tight">Google Sheet</span>
                      <span className="text-xs font-normal text-stone-600">
                        {isSheetConnected ? 'Sincronizzazione attiva' : 'Collega foglio condiviso'}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#14532D]/60" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenFaq();
                  }}
                  className="w-full flex items-center gap-3 p-3.5 rounded-2xl text-stone-700 hover:bg-stone-50 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4 text-[#C5A059]" />
                  <span>FAQ & Video Guida</span>
                </button>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setIsDrawerOpen(false)}
                  className="w-full flex items-center gap-3 p-3.5 rounded-2xl bg-[#FAF9F5] hover:bg-[#EEF6F1] border border-[#EAE4D7] text-stone-800 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 text-[#16A34A]" />
                  <span>Assistenza WhatsApp</span>
                </a>
              </div>
            </div>

            {/* Drawer Footer with Admin link */}
            <div className="pt-4 border-t border-[#EFE9DF] flex items-center justify-between">
              <span className="text-xs text-stone-400">Team Sadaqa Milano</span>
              <button
                type="button"
                onClick={() => {
                  setIsDrawerOpen(false);
                  onOpenAdmin();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-full transition-colors cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>Area Admin</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

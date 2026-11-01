import React, { useState } from 'react';
import { Shield, HelpCircle, MessageCircle, Menu, X, ShoppingBag, Users, Home, ChevronRight } from 'lucide-react';
import { AppSettings } from '../types/index.ts';
import { buildWhatsAppUrl } from '../utils/distributionLogic.ts';

export type ActiveView = 'home' | 'other-products' | 'participants';

interface HeaderProps {
  settings: AppSettings;
  currentDayTitle: string;
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  onOpenFaq: () => void;
  onOpenAdmin: () => void;
  volunteerCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  currentDayTitle,
  activeView,
  onChangeView,
  onOpenFaq,
  onOpenAdmin,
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
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#EFE9DF] px-4 sm:px-6 py-2.5 transition-colors shadow-[0_1px_6px_rgba(0,0,0,0.02)]">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => handleSelectView('home')}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <div className="relative w-10 h-10 rounded-full overflow-hidden bg-white border border-[#DFBD69]/50 shadow-[0_2px_8px_rgba(212,175,55,0.12)] flex items-center justify-center shrink-0">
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
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-[#1A1816] tracking-tight text-base sm:text-lg font-sans group-hover:text-[#8C6914] transition-colors">
                  Team Sadaqa
                </span>
                <span className="text-[9px] font-bold tracking-widest uppercase text-[#927019] bg-[#FAF5E8] border border-[#DFBD69]/35 px-1.5 py-0.5 rounded">
                  Milano
                </span>
              </div>
              <p className="text-[11px] text-stone-400 font-medium hidden sm:block">
                Distribuzione pasti & solidarietà
              </p>
            </div>
          </button>

          {/* Quick Nav / Hamburger Button */}
          <div className="flex items-center gap-2">


            {/* Hamburger Menu Button */}
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              className="flex items-center gap-2 p-2 sm:px-3 sm:py-2 text-stone-700 hover:text-[#8C6914] bg-[#FAF9F5] hover:bg-[#F2ECE0] border border-[#EAE3D4] rounded-xl transition-all cursor-pointer shadow-2xs"
              aria-label="Apri menu"
            >
              <Menu className="w-5 h-5 text-[#8C6914]" />
              <span className="text-xs font-bold hidden sm:inline">Menu</span>
            </button>
          </div>
        </div>
      </header>

      {/* Slide-out Navigation Drawer (Menu a Panino) */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-stone-900/40 backdrop-blur-xs flex justify-end animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-sm h-full shadow-2xl border-l border-[#EAE3D4] flex flex-col p-5 overflow-y-auto animate-in slide-in-from-right duration-250">
            {/* Drawer Header */}
            <div className="flex items-center justify-between pb-4 border-b border-[#EFE9DF]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#FAF5E8] border border-[#DFBD69]/40 flex items-center justify-center">
                  <img
                    src="/assets/aistudio/logo_d02f893a.jpg"
                    alt="Logo"
                    className="w-6 h-6 object-contain"
                  />
                </div>
                <span className="font-bold text-stone-900 text-sm">Team Sadaqa Menu</span>
              </div>
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                className="p-1.5 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation links */}
            <div className="py-4 space-y-1.5 flex-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 px-3 block mb-2">
                Pagine & Distribuzione
              </span>

              {/* 1. Home / 3 Essenziali */}
              <button
                type="button"
                onClick={() => handleSelectView('home')}
                className={`w-full flex items-center justify-between p-3 rounded-2xl text-left font-bold text-xs sm:text-sm transition-all cursor-pointer ${
                  activeView === 'home'
                    ? 'bg-[#FAF5E8] text-[#8C6914] border border-[#DFBD69]/40 shadow-2xs'
                    : 'text-stone-700 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Home className="w-4 h-4 text-[#C5A059]" />
                  <div>
                    <span className="block leading-tight">Distribuzione (I 3 Essenziali)</span>
                    <span className="text-[11px] font-normal text-stone-400">Pane, Affettati e Formaggio</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-300" />
              </button>

              {/* 2. Altri Prodotti & Spesa */}
              <button
                type="button"
                onClick={() => handleSelectView('other-products')}
                className={`w-full flex items-center justify-between p-3 rounded-2xl text-left font-bold text-xs sm:text-sm transition-all cursor-pointer ${
                  activeView === 'other-products'
                    ? 'bg-[#FAF5E8] text-[#8C6914] border border-[#DFBD69]/40 shadow-2xs'
                    : 'text-stone-700 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <ShoppingBag className="w-4 h-4 text-[#C5A059]" />
                  <div>
                    <span className="block leading-tight">Altri Prodotti & Spesa</span>
                    <span className="text-[11px] font-normal text-stone-400">Acqua, succhi, merendine, bicchieri...</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-300" />
              </button>

              {/* 3. Elenco Partecipanti */}
              <button
                type="button"
                onClick={() => handleSelectView('participants')}
                className={`w-full flex items-center justify-between p-3 rounded-2xl text-left font-bold text-xs sm:text-sm transition-all cursor-pointer ${
                  activeView === 'participants'
                    ? 'bg-[#FAF5E8] text-[#8C6914] border border-[#DFBD69]/40 shadow-2xs'
                    : 'text-stone-700 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Users className="w-4 h-4 text-[#C5A059]" />
                  <div>
                    <span className="block leading-tight">Elenco Volontari & Adesioni</span>
                    <span className="text-[11px] font-normal text-stone-400">{volunteerCount} volontari registrati</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-300" />
              </button>

              <div className="pt-4 border-t border-[#EFE9DF] mt-4 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 px-3 block mb-1">
                  Assistenza & Guida
                </span>

                {/* FAQ */}
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenFaq();
                  }}
                  className="w-full flex items-center gap-3 p-3 rounded-2xl text-stone-700 hover:bg-stone-50 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4 text-[#C5A059]" />
                  <span>Domande Frequenti (FAQ) & Video Guida</span>
                </button>

                {/* WhatsApp */}
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setIsDrawerOpen(false)}
                  className="w-full flex items-center gap-3 p-3 rounded-2xl bg-white border border-[#DFBD69]/40 text-stone-800 text-xs sm:text-sm font-semibold shadow-2xs transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 text-[#25D366]" />
                  <span>Scrivi su WhatsApp al coordinatore</span>
                </a>
              </div>
            </div>

            {/* Drawer Footer with Admin link */}
            <div className="pt-4 border-t border-[#EFE9DF] flex items-center justify-between">
              <span className="text-[11px] text-stone-400">Team Sadaqa Milano</span>
              <button
                type="button"
                onClick={() => {
                  setIsDrawerOpen(false);
                  onOpenAdmin();
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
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

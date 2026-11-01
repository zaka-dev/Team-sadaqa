import React from 'react';
import { Plus, HelpCircle, MessageCircle, Heart } from 'lucide-react';
import { buildWhatsAppUrl } from '../utils/distributionLogic.ts';

interface FooterBarProps {
  whatsappPhone: string;
  currentDayTitle: string;
  volunteerCount: number;
  userPledgeCount: number;
  onOpenPledge: () => void;
  onOpenFaq: () => void;
  onScrollToRegistrations: () => void;
}

export const FooterBar: React.FC<FooterBarProps> = ({
  whatsappPhone,
  currentDayTitle,
  volunteerCount,
  userPledgeCount,
  onOpenPledge,
  onOpenFaq,
  onScrollToRegistrations,
}) => {
  const whatsappUrl = buildWhatsAppUrl(whatsappPhone, currentDayTitle);

  return (
    <>
      {/* Sticky Bottom Navigation Bar */}
      <nav
        aria-label="Barra azioni rapida"
        className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#EAE3D4] shadow-[0_-4px_24px_rgba(0,0,0,0.06)] px-4 py-2"
        style={{ paddingBottom: 'calc(0.6rem + env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2.5">
          {/* FAQ & Guida */}
          <button
            type="button"
            onClick={onOpenFaq}
            className="flex flex-col items-center justify-center py-1 px-2.5 text-stone-600 hover:text-[#14532D] rounded-xl transition-colors cursor-pointer"
            title="FAQ & Guida"
          >
            <HelpCircle className="w-5 h-5 text-[#8C6914]" />
            <span className="text-[10px] font-semibold mt-0.5">FAQ & Guida</span>
          </button>

          {/* Quick jump to registrations table */}
          <button
            type="button"
            onClick={onScrollToRegistrations}
            className="flex flex-col items-center justify-center py-1 px-2.5 text-stone-600 hover:text-[#14532D] rounded-xl transition-colors cursor-pointer"
            title="Vedi partecipanti"
          >
            <div className="relative">
              <Heart className="w-5 h-5 text-[#C5A059]" />
              {volunteerCount > 0 && (
                <span className="absolute -top-1 -right-1.5 min-w-[14px] h-[14px] rounded-full bg-[#14532D] text-white text-[9px] font-bold flex items-center justify-center px-0.5">
                  {volunteerCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-semibold mt-0.5">Adesioni</span>
          </button>

          {/* Primary Action Button: Emerald + Gold + Big Plus */}
          <button
            type="button"
            onClick={onOpenPledge}
            className="flex-1 min-h-[44px] rounded-2xl bg-gradient-to-r from-[#14532D] to-[#1E6B3E] hover:from-[#0F3F22] hover:to-[#175632] active:scale-[0.98] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[0_4px_16px_rgba(20,83,45,0.35)] transition-all cursor-pointer whitespace-nowrap px-4"
          >
            <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
              <Plus className="w-4 h-4 text-white stroke-[3]" />
            </div>
            <span>Segna cosa porti</span>
          </button>

          {/* WhatsApp link */}
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center justify-center py-1 px-2.5 text-stone-600 hover:text-[#25D366] rounded-xl transition-colors cursor-pointer"
            title="WhatsApp coordinatore"
          >
            <MessageCircle className="w-5 h-5 text-[#25D366]" />
            <span className="text-[10px] font-semibold mt-0.5">WhatsApp</span>
          </a>
        </div>
      </nav>

      {/* Desktop footer note */}
      <footer className="mt-8 py-4 px-4 text-center text-[11px] text-stone-400 pb-24">
        <p>Team Sadaqa Milano · Distribuzione pasti e solidarietà di strada</p>
      </footer>
    </>
  );
};

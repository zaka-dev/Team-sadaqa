import React from 'react';

interface FooterBarProps {
  volunteerCount: number;
  ctaSubtext: string;
  isParticipantsOpen: boolean;
  onToggleParticipants: () => void;
  onOpenPledge: () => void;
}

export const FooterBar: React.FC<FooterBarProps> = ({
  volunteerCount,
  ctaSubtext,
  isParticipantsOpen,
  onToggleParticipants,
  onOpenPledge,
}) => {
  return (
    <>
      {/* Tablo-inspired 2-button Sticky Bottom Action Bar */}
      <nav
        aria-label="Azioni principali"
        className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#EAE4D7] shadow-[0_-4px_24px_rgba(0,0,0,0.05)] px-4 py-2.5"
        style={{ paddingBottom: 'calc(0.65rem + env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="max-w-xl mx-auto flex items-center gap-3">
          {/* Left Secondary Pill Button (Tablo's "Chiudi" / "Partecipanti" slot) */}
          <button
            type="button"
            onClick={onToggleParticipants}
            className="min-h-[48px] px-5 rounded-full bg-[#F2EFE7] hover:bg-[#E8E3D6] active:scale-[0.98] text-stone-800 font-bold text-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            {isParticipantsOpen ? 'Chiudi' : `Partecipanti (${volunteerCount})`}
          </button>

          {/* Right Primary Dominant Two-Line Gold CTA Button (Tablo's iconic action pill remixed in Sadaqa Gold) */}
          <button
            type="button"
            onClick={onOpenPledge}
            className="flex-1 min-h-[48px] px-5 py-1.5 rounded-full bg-[#DFBD69] hover:bg-[#D5AF52] active:scale-[0.98] text-[#1A1610] shadow-[0_4px_16px_rgba(213,175,82,0.34)] transition-all cursor-pointer flex flex-col items-center justify-center text-center"
          >
            <span className="text-sm font-extrabold leading-tight tracking-tight whitespace-nowrap">
              Segna cosa porti
            </span>
            <span className="text-[11px] font-semibold text-[#3C2F12]/85 leading-tight mt-0.5 truncate max-w-full">
              ({ctaSubtext})
            </span>
          </button>
        </div>
      </nav>

      {/* Quiet footer note */}
      <footer className="mt-6 py-4 px-4 text-center text-xs text-stone-400 pb-28">
        <p>Team Sadaqa Milano · Distribuzione pasti e solidarietà di strada</p>
      </footer>
    </>
  );
};

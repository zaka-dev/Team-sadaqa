import React from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import { Pledge, ProductSummary } from '../types/index.ts';
import {
  getVolunteerInitials,
  getVolunteerAvatarTone,
  getEssentialsOverview,
} from '../utils/distributionLogic.ts';

interface ParticipantsSummaryCardProps {
  pledges: Pledge[];
  summaries: ProductSummary[];
  userTokens: string[];
  onOpenParticipants: () => void;
  onOpenPledge: () => void;
}

export const ParticipantsSummaryCard: React.FC<ParticipantsSummaryCardProps> = ({
  pledges,
  summaries,
  userTokens,
  onOpenParticipants,
  onOpenPledge,
}) => {
  const overview = getEssentialsOverview(summaries);
  const visiblePledges = pledges.slice(0, 6);
  const extraCount = Math.max(0, pledges.length - visiblePledges.length);

  const participantNames = pledges
    .slice(0, 3)
    .map((p) => (p.isAnonymous ? 'Volontario anonimo' : p.volunteerName));

  return (
    <section className="bg-white border border-[#EAE4D7] rounded-2xl p-4 sm:p-5 shadow-[0_2px_10px_rgba(0,0,0,0.025)] h-full flex flex-col justify-between">
      {/* Top Row: Title + Vedi lista */}
      <button
        type="button"
        onClick={onOpenParticipants}
        className="w-full text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D] rounded-xl"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-[15px] sm:text-base font-extrabold text-stone-900 tracking-tight">
            Partecipanti{' '}
            <span className="font-mono tabular-nums text-stone-500 font-bold">
              ({pledges.length})
            </span>
          </h3>

          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#14532D] group-hover:underline whitespace-nowrap shrink-0">
            <span>Vedi tutti</span>
            <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>

        {/* Tablo-inspired full-width bold progress bar */}
        <div
          className="w-full h-2.5 bg-[#EFECE3] rounded-full overflow-hidden mb-3.5"
          role="progressbar"
          aria-valuenow={overview.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Copertura alimenti essenziali"
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              overview.allCovered
                ? 'bg-[#15803D]'
                : 'bg-gradient-to-r from-[#DFBD69] to-[#C8A13B]'
            }`}
            style={{ width: `${Math.max(overview.percent > 0 ? 6 : 0, overview.percent)}%` }}
          />
        </div>
      </button>

      {/* Overlapping Circular Avatars Row + Quick Add Circle */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center min-w-0">
          <button
            type="button"
            onClick={onOpenParticipants}
            className="flex items-center -space-x-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D] rounded-full"
            aria-label={`Visualizza tutti i ${pledges.length} partecipanti`}
          >
            {visiblePledges.map((p) => {
              const initials = getVolunteerInitials(p.volunteerName, p.isAnonymous);
              const tone = getVolunteerAvatarTone(p.id + p.volunteerName, p.isAnonymous);
              const isOwner = Boolean(p.userToken && userTokens.includes(p.userToken));

              return (
                <div
                  key={p.id}
                  title={p.isAnonymous ? 'Volontario anonimo' : p.volunteerName}
                  className={`relative w-10 h-10 rounded-full ${tone.bg} ${tone.text} ring-2 ${
                    isOwner ? 'ring-[#DFBD69]' : 'ring-white'
                  } flex items-center justify-center text-xs font-extrabold tracking-tight shadow-2xs`}
                >
                  {initials}
                </div>
              );
            })}

            {extraCount > 0 && (
              <div className="w-10 h-10 rounded-full bg-[#FAF6EC] text-[#8C6914] ring-2 ring-white flex items-center justify-center text-xs font-bold font-mono">
                +{extraCount}
              </div>
            )}
          </button>

          {/* Quick + avatar trigger to join immediately */}
          <button
            type="button"
            onClick={onOpenPledge}
            aria-label="Aggiungi il tuo contributo"
            title="Aggiungi cosa porti"
            className={`${
              visiblePledges.length > 0 ? 'ml-2' : ''
            } w-10 h-10 rounded-full border border-dashed border-[#C5A059] bg-[#FAF8F2] hover:bg-[#F3E9D2] text-[#8C6914] flex items-center justify-center transition-colors cursor-pointer shrink-0`}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {/* Clean tabular coverage summary */}
        <div className="text-right shrink-0">
          <p className="font-mono tabular-nums text-xs font-bold text-stone-800">
            {overview.promised}/{overview.target}
          </p>
          <p className="text-[11px] text-stone-500">essenziali</p>
        </div>
      </div>

      {/* Quiet Unboxed Footer Metadata Line */}
      <div className="mt-3 pt-2.5 border-t border-[#F4EFE6] flex items-center justify-between gap-2 text-xs text-stone-500">
        <p className="truncate">
          {pledges.length === 0 ? (
            'Nessun volontario ancora iscritto · Sii il primo!'
          ) : (
            <>
              <span className="text-stone-700 font-medium">
                {participantNames.join(', ')}
                {pledges.length > 3 ? ` e altri ${pledges.length - 3}` : ''}
              </span>
            </>
          )}
        </p>
        <span className="text-[11px] font-medium text-[#14532D] whitespace-nowrap shrink-0">
          {overview.percent}% coperto
        </span>
      </div>
    </section>
  );
};

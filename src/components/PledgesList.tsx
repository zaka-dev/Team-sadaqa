import React from 'react';
import { Edit3, Trash2, Heart } from 'lucide-react';
import { Pledge, DistributionDay } from '../types/index.ts';

interface PledgesListProps {
  pledges: Pledge[];
  currentDistributionDay: DistributionDay;
  onEditPledge: (pledge: Pledge) => void;
  onDeletePledge: (pledgeId: string) => Promise<void>;
  userTokens: string[];
}

export const PledgesList: React.FC<PledgesListProps> = ({
  pledges,
  currentDistributionDay,
  onEditPledge,
  onDeletePledge,
  userTokens,
}) => {
  const currentPledges = pledges.filter((p) => p.distributionId === currentDistributionDay);

  return (
    <section className="bg-white border border-[#EAE4D7] rounded-xl p-3.5 shadow-[0_1px_4px_rgba(0,0,0,0.02)] space-y-2">
      {/* Simple Header */}
      <div className="flex items-center justify-between pb-1.5 border-b border-[#F7F3EC]">
        <div className="flex items-center gap-2">
          <h2 className="text-xs sm:text-sm font-bold text-stone-900 tracking-tight">
            Partecipanti Registrati
          </h2>
          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-[#FAF5E8] text-[#8C6914] border border-[#DFBD69]/30 font-mono font-bold">
            {currentPledges.length}
          </span>
        </div>
        <span className="text-[10px] text-stone-400">
          Chi porta cosa stasera
        </span>
      </div>

      {currentPledges.length === 0 ? (
        <div className="text-center py-4 bg-[#FAF9F6] rounded-lg border border-dashed border-[#E5DFD4]">
          <Heart className="w-4 h-4 text-[#C5A059] mx-auto mb-1 opacity-70" />
          <p className="text-[11px] text-stone-500 font-medium">
            Nessun volontario ancora registrato.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#F8F5EE]">
          {currentPledges.map((p) => {
            const isMyPledge = Boolean(p.userToken && userTokens.includes(p.userToken));

            return (
              <div
                key={p.id}
                className="py-2 flex items-center justify-between gap-2 hover:bg-[#FAF9F6]/60 px-1 rounded-md transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-stone-900 text-xs truncate">
                      {p.isAnonymous ? 'Volontario anonimo' : p.volunteerName}
                    </span>
                    {isMyPledge && (
                      <span className="text-[8px] font-bold uppercase tracking-wider text-[#8C6914] bg-[#FAF5E8] border border-[#DFBD69]/30 px-1 py-0.2 rounded">
                        Tu
                      </span>
                    )}
                  </div>

                  {/* Clean text line of items */}
                  <p className="text-[11px] text-stone-600 truncate mt-0.5">
                    {p.items
                      .map((it) => `${it.productName} (${it.quantity} ${it.unit || 'pz'})`)
                      .join(' · ')}
                    {p.notes && <span className="text-stone-400 italic ml-1">«{p.notes}»</span>}
                  </p>
                </div>

                {/* Edit / Delete actions for creator */}
                {isMyPledge && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditPledge(p)}
                      className="p-1 text-stone-400 hover:text-[#8C6914] rounded transition-colors cursor-pointer"
                      title="Modifica"
                      aria-label="Modifica"
                    >
                      <Edit3 className="w-3 h-3 text-[#C5A059]" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (confirm('Vuoi annullare il tuo contributo?')) {
                          await onDeletePledge(p.id);
                        }
                      }}
                      className="p-1 text-stone-300 hover:text-rose-600 rounded transition-colors cursor-pointer"
                      title="Annulla"
                      aria-label="Annulla"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

import React from 'react';
import { ShoppingCart, Plus, ChevronRight, Edit3, Trash2 } from 'lucide-react';
import { Pledge, PledgeItem } from '../types/index.ts';

interface RestoDellaSpesaCardProps {
  pledges: Pledge[];
  userTokens: string[];
  onOpenPledge: () => void;
  onEditPledge: (pledge: Pledge) => void;
  onDeletePledge: (pledgeId: string) => Promise<void>;
}

export const RestoDellaSpesaCard: React.FC<RestoDellaSpesaCardProps> = ({
  pledges,
  userTokens,
  onOpenPledge,
  onEditPledge,
  onDeletePledge,
}) => {
  // Flatten pledge items to display rows like the table in the screenshot
  const rows: {
    pledge: Pledge;
    item: PledgeItem;
    isOwner: boolean;
  }[] = [];

  for (const p of pledges) {
    const isOwner = Boolean(p.userToken && userTokens.includes(p.userToken));
    for (const item of p.items) {
      if (Number(item.quantity) > 0) {
        rows.push({ pledge: p, item, isOwner });
      }
    }
  }

  return (
    <section className="bg-white border border-[#EBE5D8] rounded-2xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
            <ShoppingCart className="w-5 h-5 text-[#14532D]" />
          </div>

          <div>
            <h3 className="text-base font-extrabold text-stone-900 tracking-tight leading-tight">
              Resto della spesa
            </h3>
            <p className="text-[11px] text-stone-400">
              Scrivi cosa porti entro le 18:00
            </p>
          </div>
        </div>

        {/* Green + Aggiungi Button */}
        <button
          type="button"
          onClick={onOpenPledge}
          className="inline-flex items-center gap-1.5 py-1.5 px-3.5 rounded-xl bg-[#14532D] hover:bg-[#0F3E22] active:scale-95 text-white font-extrabold text-xs transition-all cursor-pointer shadow-[0_2px_8px_rgba(20,83,45,0.25)] shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Aggiungi</span>
        </button>
      </div>

      {/* Table: Nome | Prodotto | Quantità */}
      <div className="overflow-hidden rounded-xl border border-[#F0EAE0]">
        {/* Table Header */}
        <div className="grid grid-cols-12 bg-[#FAF5E8] px-3 py-2 text-xs font-bold text-stone-800 border-b border-[#EFE9DF]">
          <div className="col-span-4 truncate">Nome</div>
          <div className="col-span-5 truncate">Prodotto</div>
          <div className="col-span-3 text-right">Quantità</div>
        </div>

        {/* Rows */}
        {rows.length === 0 ? (
          <div className="p-4 text-center text-xs text-stone-400 bg-white">
            Nessun volontario ancora registrato.{' '}
            <button
              type="button"
              onClick={onOpenPledge}
              className="text-[#14532D] font-bold underline cursor-pointer"
            >
              Aggiungi cosa porti!
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#F6F2EB] bg-white">
            {rows.map(({ pledge, item, isOwner }, idx) => (
              <div
                key={`${pledge.id}-${idx}`}
                onClick={() => onEditPledge(pledge)}
                className={`grid grid-cols-12 items-center px-3 py-2.5 text-xs transition-colors cursor-pointer hover:bg-[#FAF9F6] ${
                  isOwner ? 'bg-[#FCFAF5]' : ''
                }`}
              >
                {/* Nome */}
                <div className="col-span-4 font-bold text-stone-900 truncate flex items-center gap-1.5">
                  <span className="truncate">
                    {pledge.isAnonymous ? 'Volontario anonimo' : pledge.volunteerName}
                  </span>
                  {isOwner && (
                    <span className="text-[9px] font-bold uppercase text-[#8C6914] bg-[#FAF5E8] border border-[#DFBD69]/40 px-1 py-0.2 rounded shrink-0">
                      Tu
                    </span>
                  )}
                </div>

                {/* Prodotto */}
                <div className="col-span-5 text-stone-700 font-medium truncate">
                  {item.productName}
                </div>

                {/* Quantità + Chevron/Actions */}
                <div className="col-span-3 flex items-center justify-end gap-1.5 text-right font-mono font-bold text-stone-900">
                  <span>{item.quantity}</span>
                  {isOwner ? (
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (confirm('Vuoi annullare questo impegno?')) {
                          await onDeletePledge(pledge.id);
                        }
                      }}
                      className="p-1 text-stone-400 hover:text-rose-600 rounded transition-colors"
                      title="Elimina"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-stone-400" />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

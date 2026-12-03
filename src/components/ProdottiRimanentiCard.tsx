import React, { useState } from 'react';
import { Plus, Search, ChevronRight, ChevronDown, Check } from 'lucide-react';
import { ProductSummary, Pledge } from '../types/index.ts';

interface ProdottiRimanentiCardProps {
  summaries: ProductSummary[];
  pledges: Pledge[];
  onOpenPledgeWithItem: (productId: string, productName: string) => void;
  onOpenCustomItem: () => void;
}

export const ProdottiRimanentiCard: React.FC<ProdottiRimanentiCardProps> = ({
  summaries,
  pledges,
  onOpenPledgeWithItem,
  onOpenCustomItem,
}) => {
  const [filterText, setFilterText] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);

  const otherItems = summaries.filter((s) => s.product.category === 'other');

  const filtered = otherItems.filter((s) =>
    s.product.name.toLowerCase().includes(filterText.toLowerCase())
  );

  // Show all when searching or expanded, otherwise keep top 5 for clean Tablo breathing room
  const visibleItems =
    filterText.trim().length > 0 || isExpanded ? filtered : filtered.slice(0, 5);

  const getPledgersForProduct = (productId: string) => {
    const names: string[] = [];
    for (const p of pledges) {
      for (const it of p.items) {
        if (it.productId === productId && Number(it.quantity) > 0) {
          names.push(
            `${p.isAnonymous ? 'Anonimo' : p.volunteerName} (${it.quantity})`
          );
        }
      }
    }
    return names;
  };

  return (
    <section className="bg-white border border-[#EAE4D7] rounded-2xl p-4 sm:p-5 shadow-[0_2px_10px_rgba(0,0,0,0.025)] space-y-3">
      {/* Clean Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] sm:text-base font-extrabold text-stone-900 tracking-tight">
            Altri alimenti e spesa
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Tocca un prodotto per portarlo o aggiungine uno nuovo
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCustomItem}
          className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F7F4EC] hover:bg-[#EFE8D8] border border-[#E5DEC9] text-[#78580E] font-bold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Non in lista</span>
        </button>
      </div>

      {/* Compact Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
        <input
          type="text"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder="Cerca succo, acqua, frutta, bicchieri..."
          aria-label="Cerca altri alimenti"
          className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-[#EAE4D7] bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#DFBD69]/60"
        />
      </div>

      {/* Hairline Tap-List Rows */}
      <div className="divide-y divide-[#F2EDE3]">
        {visibleItems.length === 0 ? (
          <div className="py-5 text-center text-xs text-stone-500">
            Nessun prodotto trovato.{' '}
            <button
              type="button"
              onClick={onOpenCustomItem}
              className="text-[#14532D] font-bold underline cursor-pointer"
            >
              Aggiungilo liberamente
            </button>
          </div>
        ) : (
          visibleItems.map((item) => {
            const { product, totalPromised, target, remaining, isCompleted } = item;
            const pledgers = getPledgersForProduct(product.id);

            return (
              <button
                key={product.id}
                type="button"
                onClick={() => onOpenPledgeWithItem(product.id, product.name)}
                className="w-full min-h-[50px] py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF8F4] active:bg-[#F3EFE6] px-1.5 -mx-1.5 rounded-xl transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-stone-900 text-sm truncate group-hover:text-[#14532D] transition-colors">
                      {product.name}
                    </span>
                    {product.isCustom && (
                      <span className="text-[11px] text-[#8C6914] font-medium shrink-0">
                        · Extra
                      </span>
                    )}
                  </div>
                  {pledgers.length > 0 && (
                    <p className="text-[11px] text-stone-500 truncate mt-0.5">
                      Portato da {pledgers.join(', ')}
                    </p>
                  )}
                </div>

                {/* Unboxed clean tabular counter + chevron */}
                <div className="flex items-center gap-2 shrink-0">
                  {product.isCustom ? (
                    <span className="font-mono tabular-nums text-xs font-bold text-[#15803D]">
                      {totalPromised} {product.unit}
                    </span>
                  ) : isCompleted ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#15803D]">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Coperto</span>
                    </span>
                  ) : (
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#8C6914]">
                      Mancano {remaining > 0 ? remaining : target}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-stone-800 transition-colors" />
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Expand / Collapse toggle when more than 5 items */}
      {filterText.trim().length === 0 && filtered.length > 5 && (
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="w-full min-h-[42px] pt-2 border-t border-[#F2EDE3] flex items-center justify-center gap-1.5 text-xs font-bold text-[#14532D] hover:underline cursor-pointer"
        >
          <span>
            {isExpanded
              ? 'Mostra meno prodotti'
              : `Mostra tutti gli altri prodotti (${filtered.length})`}
          </span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
          />
        </button>
      )}
    </section>
  );
};

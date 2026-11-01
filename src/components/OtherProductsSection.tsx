import React, { useState } from 'react';
import { Plus, Search, Sparkles, Check } from 'lucide-react';
import { ProductSummary, Pledge } from '../types/index.ts';

interface OtherProductsSectionProps {
  summaries: ProductSummary[];
  pledges: Pledge[];
  onOpenPledgeWithItem: (productId: string, productName: string) => void;
  onOpenCustomItem: () => void;
}

export const OtherProductsSection: React.FC<OtherProductsSectionProps> = ({
  summaries,
  pledges,
  onOpenPledgeWithItem,
  onOpenCustomItem,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const otherSummaries = summaries.filter((s) => s.product.category === 'other');

  const filtered = otherSummaries.filter((s) =>
    s.product.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <section className="bg-white border border-[#EAE4D7] rounded-xl p-3.5 shadow-[0_1px_4px_rgba(0,0,0,0.02)] space-y-2.5">
      {/* Simple Header */}
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#F7F3EC]">
        <div>
          <h2 className="text-xs sm:text-sm font-bold text-stone-900 tracking-tight">
            Altri Alimenti & Spesa
          </h2>
          <span className="text-[10px] text-stone-400">
            Succhi, acqua, merendine, tovaglioli e bicchieri
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenCustomItem}
          className="inline-flex items-center gap-1 py-1 px-2.5 rounded-lg bg-[#FAF8F3] hover:bg-[#FAF2DF] text-[#8C6914] border border-[#DFBD69]/40 font-bold text-[10px] sm:text-xs transition-all cursor-pointer shadow-2xs"
        >
          <Sparkles className="w-3 h-3 text-[#C5A059]" />
          <span>+ Altro non in lista</span>
        </button>
      </div>

      {/* Slim Search */}
      <div className="relative">
        <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cerca alimento..."
          className="w-full pl-7 pr-3 py-1.5 text-xs rounded-lg border border-[#E8E2D6] bg-[#FAF9F6] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#DFBD69]"
        />
      </div>

      {/* Super Simple Clean List */}
      <div className="divide-y divide-[#F8F5EE]">
        {filtered.length === 0 ? (
          <p className="py-4 text-center text-xs text-stone-400">
            Nessun alimento trovato.{' '}
            <button
              type="button"
              onClick={onOpenCustomItem}
              className="text-[#8C6914] font-bold underline cursor-pointer"
            >
              Aggiungilo tu!
            </button>
          </p>
        ) : (
          filtered.map((item) => {
            const { product, totalPromised, target, remaining, isCompleted } = item;

            return (
              <div
                key={product.id}
                className="py-1.5 flex items-center justify-between gap-2 hover:bg-[#FAF9F6] px-1 rounded-md transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-stone-900 text-xs truncate">
                      {product.name}
                    </span>
                    {product.isCustom && (
                      <span className="text-[9px] bg-[#FAF5E8] border border-[#DFBD69]/30 text-[#8C6914] px-1 py-0.2 rounded">
                        Nuovo
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-[10px] text-stone-500 font-mono flex-wrap">
                    <span>
                      <strong className="text-stone-800">{totalPromised}</strong>
                      {target > 0 ? `/${target}` : ''} {product.unit}
                    </span>
                    {target > 0 && (
                      <span className="whitespace-nowrap">
                        ·{' '}
                        {isCompleted ? (
                          <span className="text-emerald-700 font-bold inline-flex items-center gap-0.5">
                            <Check className="w-2.5 h-2.5 text-emerald-600" /> Coperto
                          </span>
                        ) : (
                          <span className="text-[#8C6914] font-medium">mancano {remaining}</span>
                        )}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenPledgeWithItem(product.id, product.name)}
                  className="inline-flex items-center gap-1 py-1 px-2.5 rounded-lg bg-[#FAF8F3] hover:bg-[#FAF2DF] border border-[#E8E1D3] hover:border-[#DFBD69] text-stone-800 font-bold text-[11px] transition-all cursor-pointer shrink-0 shadow-2xs"
                >
                  <Plus className="w-3 h-3 text-[#C5A059]" />
                  <span>Porto io</span>
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};

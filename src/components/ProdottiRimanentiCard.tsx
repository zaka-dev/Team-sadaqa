import React, { useState } from 'react';
import { Package, Plus, Search } from 'lucide-react';
import { ProductSummary } from '../types/index.ts';

interface ProdottiRimanentiCardProps {
  summaries: ProductSummary[];
  onOpenPledgeWithItem: (productId: string, productName: string) => void;
  onOpenCustomItem: () => void;
}

export const ProdottiRimanentiCard: React.FC<ProdottiRimanentiCardProps> = ({
  summaries,
  onOpenPledgeWithItem,
  onOpenCustomItem,
}) => {
  const [filterText, setFilterText] = useState('');

  // Other items (not in the 3 essentials)
  const otherItems = summaries.filter((s) => s.product.category === 'other');

  const filtered = otherItems.filter((s) =>
    s.product.name.toLowerCase().includes(filterText.toLowerCase())
  );

  return (
    <section className="bg-white border border-[#EBE5D8] rounded-2xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#FAF5E8] border border-[#DFBD69]/40 flex items-center justify-center shrink-0">
            <Package className="w-4 h-4 text-[#C5A059]" />
          </div>
          <h3 className="text-base font-extrabold text-stone-900 tracking-tight leading-tight">
            Prodotti non in lista
          </h3>
        </div>

        <button
          type="button"
          onClick={onOpenCustomItem}
          className="inline-flex items-center gap-1 py-1 px-2.5 rounded-lg bg-[#FAF9F5] hover:bg-[#F2ECE0] border border-[#DFBD69]/40 text-[#8C6914] font-bold text-xs transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nuovo</span>
        </button>
      </div>

      {/* Quick Filter */}
      {otherItems.length > 6 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Cerca prodotto..."
            className="w-full pl-8 pr-3 py-1 text-xs rounded-lg border border-[#EAE3D4] bg-[#FAF9F6] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#DFBD69]"
          />
        </div>
      )}

      {/* List matching reference screenshot: Product Name on left, Beige/Gold pill counter on right */}
      <div className="divide-y divide-[#F6F2EB]">
        {filtered.map((item) => {
          const { product, remaining, isCompleted } = item;

          return (
            <button
              key={product.id}
              type="button"
              onClick={() => onOpenPledgeWithItem(product.id, product.name)}
              className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF9F6] px-2 rounded-lg transition-colors cursor-pointer group"
            >
              <div className="min-w-0 flex-1 flex items-center gap-2">
                <span className="font-semibold text-stone-900 text-xs sm:text-sm truncate group-hover:text-[#14532D] transition-colors">
                  {product.name}
                </span>
                {product.isCustom && (
                  <span className="text-[9px] bg-[#FAF5E8] text-[#8C6914] px-1.5 py-0.2 rounded border border-[#DFBD69]/30">
                    Aggiunto
                  </span>
                )}
              </div>

              {/* Counter pill: soft warm beige/gold badge */}
              <div className="shrink-0 flex items-center gap-1">
                {isCompleted ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                    Coperto ✓
                  </span>
                ) : (
                  <span className="min-w-[32px] text-center px-2 py-0.5 rounded-md bg-[#F4E9CD] text-[#5C450C] font-mono font-bold text-xs shadow-2xs group-hover:bg-[#DFBD69] group-hover:text-[#1B1813] transition-colors">
                    {remaining > 0 ? remaining : product.targetQuantity || '—'}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

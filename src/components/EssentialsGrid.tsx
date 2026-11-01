import React from 'react';
import { ChevronRight, Check } from 'lucide-react';
import { ProductSummary, Pledge } from '../types/index.ts';

interface EssentialsGridProps {
  summaries: ProductSummary[];
  pledges: Pledge[];
  onOpenPledgeWithItem: (productId: string, productName: string) => void;
}

export const EssentialsGrid: React.FC<EssentialsGridProps> = ({
  summaries,
  pledges,
  onOpenPledgeWithItem,
}) => {
  const essentials = summaries.filter((s) => s.product.category === 'essential');

  // Compute total progress
  const totalPromised = essentials.reduce((acc, curr) => acc + curr.totalPromised, 0);
  const totalTarget = essentials.reduce((acc, curr) => acc + curr.target, 0);

  const getProductIcon = (name: string) => {
    const lower = name.toLowerCase();
    if (lower.includes('pane')) return '🍞';
    if (lower.includes('affettat')) return '🥩';
    return '🧀';
  };

  return (
    <section className="bg-white border border-[#EBE5D8] rounded-2xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-base font-extrabold text-stone-900 tracking-tight">
          Essenziali
        </h3>

        <span className="text-xs font-bold text-[#14532D] bg-[#E8F5EE] border border-emerald-200/80 px-2.5 py-0.5 rounded-full font-mono">
          {totalPromised} / {totalTarget} totali
        </span>
      </div>

      {/* 3 Essential Rows */}
      <div className="divide-y divide-[#F6F2EB]">
        {essentials.map((item) => {
          const { product, totalPromised, target, percent, isCompleted } = item;
          const icon = getProductIcon(product.name);

          // Find who brought this item for tooltip or detail
          const pledgerNames: string[] = [];
          for (const p of pledges) {
            for (const it of p.items) {
              if (it.productId === product.id && Number(it.quantity) > 0) {
                pledgerNames.push(p.isAnonymous ? 'Anonimo' : p.volunteerName);
              }
            }
          }

          return (
            <button
              key={product.id}
              type="button"
              onClick={() => onOpenPledgeWithItem(product.id, product.name)}
              className="w-full py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-left hover:bg-[#FAF9F5] active:bg-[#F2ECE0] transition-colors rounded-xl px-1 cursor-pointer group"
            >
              {/* Left: Icon & Name */}
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span className="text-2xl shrink-0 group-hover:scale-110 transition-transform">
                  {icon}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="font-bold text-stone-900 text-xs sm:text-sm truncate">
                    {product.name}
                  </div>
                  {pledgerNames.length > 0 ? (
                    <div className="text-[10px] text-stone-400 truncate">
                      {pledgerNames.slice(0, 3).join(', ')}
                      {pledgerNames.length > 3 ? ` +${pledgerNames.length - 3}` : ''}
                    </div>
                  ) : (
                    <div className="text-[10px] text-stone-400">
                      Tocca per aggiungere
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Counter, Progress Bar, and Check or Chevron */}
              <div className="flex items-center gap-2 shrink-0">
                {/* Numeric Ratio */}
                <span className="font-mono text-xs font-semibold text-stone-700 min-w-[36px] text-right">
                  {totalPromised}/{target}
                </span>

                {/* Smooth Progress Bar */}
                <div className="w-14 sm:w-24 h-2 bg-[#EFEAE1] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isCompleted ? 'bg-[#15803D]' : 'bg-[#15803D]'
                    }`}
                    style={{ width: `${Math.min(100, percent)}%` }}
                  />
                </div>

                {/* Status indicator: green checkmark or chevron */}
                <div className="w-5 flex items-center justify-center">
                  {isCompleted ? (
                    <div className="w-5 h-5 rounded-full bg-[#15803D] text-white flex items-center justify-center shadow-2xs">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>
                  ) : (
                    <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-stone-700 transition-colors" />
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

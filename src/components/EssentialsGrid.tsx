import React from 'react';
import { ChevronRight, Check } from 'lucide-react';
import { ProductSummary, Pledge } from '../types/index.ts';
import { generateSmartAdvice } from '../utils/distributionLogic.ts';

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
  const advice = generateSmartAdvice(summaries);

  const totalPromised = essentials.reduce((acc, curr) => acc + curr.totalPromised, 0);
  const totalTarget = essentials.reduce((acc, curr) => acc + curr.target, 0);

  const getProductVisual = (name: string) => {
    const lower = name.toLowerCase();
    if (lower.includes('pane')) return { icon: '🍞', bg: 'bg-[#FAF3E0]' };
    if (lower.includes('affettat')) return { icon: '🥩', bg: 'bg-[#F8ECEA]' };
    return { icon: '🧀', bg: 'bg-[#FDF6DD]' };
  };

  return (
    <section className="bg-white border border-[#EAE4D7] rounded-2xl p-4 sm:p-5 shadow-[0_2px_10px_rgba(0,0,0,0.025)]">
      {/* Header + Discreet Smart Advice */}
      <div className="mb-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[15px] sm:text-base font-extrabold text-stone-900 tracking-tight">
            Alimenti essenziali
          </h3>
          <span className="font-mono tabular-nums text-xs font-bold text-[#14532D] whitespace-nowrap shrink-0">
            {totalPromised}/{totalTarget} totali
          </span>
        </div>
        <p className="text-xs text-stone-500 mt-1 leading-snug line-clamp-2">
          {advice.message}
        </p>
      </div>

      {/* Tablo-inspired spacious tap-list rows with hairline dividers */}
      <div className="divide-y divide-[#F2EDE3]">
        {essentials.map((item) => {
          const { product, totalPromised, target, remaining, percent, isCompleted } = item;
          const visual = getProductVisual(product.name);
          const shortUnit = product.unit === 'confezioni' ? 'conf.' : product.unit;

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
              className="w-full min-h-[60px] py-2.5 first:pt-1.5 last:pb-1 flex items-center justify-between gap-3 text-left hover:bg-[#FAF8F4] active:bg-[#F3EFE6] transition-colors rounded-xl px-1.5 -mx-1.5 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D]"
            >
              {/* Left: Circular icon container */}
              <div
                className={`w-10 h-10 rounded-full ${visual.bg} flex items-center justify-center text-xl shrink-0 transition-transform group-hover:scale-105`}
                aria-hidden="true"
              >
                {visual.icon}
              </div>

              {/* Center: Title, slim progress bar, quiet unboxed metadata */}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-stone-900 text-sm truncate">
                    {product.name}
                  </span>
                  <span className="font-mono tabular-nums text-xs font-bold text-stone-700 shrink-0">
                    {totalPromised}/{target}
                  </span>
                </div>

                <div className="w-full h-1.5 bg-[#EFECE3] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isCompleted ? 'bg-[#15803D]' : 'bg-[#15803D]'
                    }`}
                    style={{ width: `${Math.min(100, percent)}%` }}
                  />
                </div>

                <div className="flex items-center gap-1.5 text-[11px] text-stone-500">
                  {isCompleted ? (
                    <span className="text-[#15803D] font-semibold whitespace-nowrap">
                      Coperto
                    </span>
                  ) : (
                    <span className="text-[#8C6914] font-semibold whitespace-nowrap">
                      Mancano {remaining} {shortUnit}
                    </span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="truncate">
                    {pledgerNames.length > 0
                      ? pledgerNames.slice(0, 3).join(', ') +
                        (pledgerNames.length > 3 ? ` +${pledgerNames.length - 3}` : '')
                      : 'Tocca per portare'}
                  </span>
                </div>
              </div>

              {/* Right: Status Check or Chevron */}
              <div className="w-6 flex items-center justify-center shrink-0">
                {isCompleted ? (
                  <span className="w-6 h-6 rounded-full bg-[#15803D] text-white flex items-center justify-center">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                ) : (
                  <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-stone-800 group-hover:translate-x-0.5 transition-all" />
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

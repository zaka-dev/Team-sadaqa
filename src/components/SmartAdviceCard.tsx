import React from 'react';
import { Sparkles, CheckCircle2 } from 'lucide-react';
import { ProductSummary } from '../types/index.ts';
import { generateSmartAdvice } from '../utils/distributionLogic.ts';

interface SmartAdviceCardProps {
  summaries: ProductSummary[];
  onSelectProductShortcut?: (productName: string) => void;
}

export const SmartAdviceCard: React.FC<SmartAdviceCardProps> = ({
  summaries,
  onSelectProductShortcut,
}) => {
  const advice = generateSmartAdvice(summaries);

  const essentials = summaries.filter((s) => s.product.category === 'essential');
  const allEssentialsDone = essentials.length > 0 && essentials.every((e) => e.isCompleted);

  return (
    <div className="bg-white border border-[#EAE3D4] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-all shadow-[0_2px_12px_rgba(0,0,0,0.02)]">
      <div className="flex items-start gap-3.5">
        <div className="p-2.5 rounded-xl bg-[#FAF6EC] border border-[#DFBD69]/30 text-[#927019] shrink-0 mt-0.5">
          {allEssentialsDone ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          ) : (
            <Sparkles className="w-5 h-5 text-[#C5A059]" />
          )}
        </div>

        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#927019] bg-[#FAF5E8] border border-[#DFBD69]/30 px-2 py-0.5 rounded-md">
              {advice.badge}
            </span>
          </div>
          <p className="mt-1 text-sm text-stone-800 font-medium leading-relaxed">
            {advice.message}
          </p>

          {/* Quick-tap priority products */}
          {advice.priorityProducts.length > 0 && onSelectProductShortcut && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-stone-400 font-medium">Priorità:</span>
              {advice.priorityProducts.map((pName) => (
                <button
                  key={pName}
                  type="button"
                  onClick={() => onSelectProductShortcut(pName)}
                  className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-[#DFBD69]/40 hover:border-[#DFBD69] text-stone-800 hover:bg-[#FAF8F2] shadow-2xs transition-all cursor-pointer"
                >
                  + Porta {pName}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

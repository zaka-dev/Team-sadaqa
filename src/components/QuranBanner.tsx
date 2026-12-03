import React, { useState, useEffect } from 'react';
import { Sparkles, RefreshCw } from 'lucide-react';
import { QuranVerse } from '../types/index.ts';

interface QuranBannerProps {
  verses: QuranVerse[];
}

export const QuranBanner: React.FC<QuranBannerProps> = ({ verses }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);

  useEffect(() => {
    if (!verses || verses.length <= 1) return;
    const interval = setInterval(() => {
      handleNext();
    }, 18000);
    return () => clearInterval(interval);
  }, [verses, currentIndex]);

  if (!verses || verses.length === 0) return null;

  const currentVerse = verses[currentIndex];

  const handleNext = () => {
    setIsTransitioning(true);
    setTimeout(() => {
      setCurrentIndex((prev) => (prev + 1) % verses.length);
      setIsTransitioning(false);
    }, 160);
  };

  return (
    <section className="bg-gradient-to-r from-[#FCFBF8] via-[#FAF7F0] to-[#FCFBF8] border-b border-[#ECE5D8] py-2 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
        <div
          className={`min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:gap-3 transition-opacity duration-200 ${
            isTransitioning ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] font-bold text-[#A47F24] uppercase tracking-wider flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#C5A059]" />
              <span className="hidden sm:inline">Sadaqa</span>
            </span>
            <span
              dir="rtl"
              className="font-amiri text-base sm:text-lg text-stone-900 leading-none pt-0.5"
            >
              {currentVerse.arabic}
            </span>
          </div>

          <p className="text-[11px] sm:text-xs text-stone-600 italic truncate sm:overflow-visible">
            «{currentVerse.translation.replace(/^«+|»+$/g, '').trim()}»{' '}
            <span className="text-[10px] font-semibold text-[#A47F24] not-italic ml-1">
              — {currentVerse.reference}
            </span>
          </p>
        </div>

        {verses.length > 1 && (
          <button
            type="button"
            onClick={handleNext}
            title="Mostra un altro versetto"
            className="p-1 text-stone-400 hover:text-[#927019] hover:bg-white/80 rounded-md transition-colors cursor-pointer shrink-0"
            aria-label="Altro versetto"
          >
            <RefreshCw className="w-3 h-3" />
          </button>
        )}
      </div>
    </section>
  );
};

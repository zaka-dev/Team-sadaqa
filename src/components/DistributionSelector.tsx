import React from 'react';
import { MapPin, Clock, AlertTriangle, Navigation } from 'lucide-react';
import { DistributionDay, DistributionInfo } from '../types/index.ts';

interface DistributionSelectorProps {
  currentDay: DistributionDay;
  onSelectDay: (day: DistributionDay) => void;
  distributions: Record<DistributionDay, DistributionInfo>;
  volunteerCounts: Record<DistributionDay, number>;
}

export const DistributionSelector: React.FC<DistributionSelectorProps> = ({
  currentDay,
  onSelectDay,
  distributions,
  volunteerCounts,
}) => {
  const activeInfo = distributions[currentDay];

  return (
    <section className="bg-white border border-[#EAE4D7] rounded-2xl p-4 sm:p-6 shadow-[0_2px_12px_rgba(0,0,0,0.02)]">
      {/* Deadline alert - minimal, polite and elegant */}
      <div className="flex items-center gap-2.5 p-3 mb-5 rounded-xl bg-[#FDFBF7] border border-[#DFBD69]/35 text-[#3E3219] text-xs sm:text-sm font-medium">
        <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-[#C5A059] shrink-0" />
        <div className="flex-1">
          <span className="font-bold">Promemoria:</span> Scrivi cosa porti{' '}
          <strong className="text-[#8C6914] font-bold underline decoration-[#DFBD69]">
            entro le ore 18:00
          </strong>{' '}
          per preparare i sacchetti alimentari.
        </div>
      </div>

      {/* Segmented Switch for Mercoledì / Venerdì */}
      <div className="grid grid-cols-2 p-1 bg-[#F7F5F0] rounded-2xl gap-1 mb-5 border border-[#EDE7DC]">
        <button
          type="button"
          onClick={() => onSelectDay('wednesday')}
          className={`relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 py-3 px-3 rounded-xl font-bold text-sm sm:text-base transition-all cursor-pointer ${
            currentDay === 'wednesday'
              ? 'bg-white text-[#1C1917] shadow-xs border border-[#DFBD69]/40 ring-1 ring-[#DFBD69]/20'
              : 'text-stone-500 hover:text-stone-800 hover:bg-white/40'
          }`}
        >
          <span className="tracking-tight">Mercoledì</span>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#FAF7F0] text-[#8C6914] border border-[#DFBD69]/25 whitespace-nowrap">
            San Babila
          </span>
          <span className="text-[11px] font-normal text-stone-400 sm:ml-auto">
            {volunteerCounts.wednesday} volontar{volunteerCounts.wednesday === 1 ? 'io' : 'i'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectDay('friday')}
          className={`relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 py-3 px-3 rounded-xl font-bold text-sm sm:text-base transition-all cursor-pointer ${
            currentDay === 'friday'
              ? 'bg-white text-[#1C1917] shadow-xs border border-[#DFBD69]/40 ring-1 ring-[#DFBD69]/20'
              : 'text-stone-500 hover:text-stone-800 hover:bg-white/40'
          }`}
        >
          <span className="tracking-tight">Venerdì</span>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#FAF7F0] text-[#8C6914] border border-[#DFBD69]/25 whitespace-nowrap">
            Centrale / Rep.
          </span>
          <span className="text-[11px] font-normal text-stone-400 sm:ml-auto">
            {volunteerCounts.friday} volontar{volunteerCounts.friday === 1 ? 'io' : 'i'}
          </span>
        </button>
      </div>

      {/* Distribution Details Card */}
      <div className="bg-[#FAF9F5] rounded-xl p-4 border border-[#ECE5D8] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-stone-900 font-semibold text-sm sm:text-base">
            <span className="w-2 h-2 rounded-full bg-[#DFBD69] shrink-0 shadow-[0_0_8px_rgba(223,189,105,0.6)]" />
            <span>{activeInfo.fullTitle}</span>
            <span className="text-stone-300">·</span>
            <span className="text-stone-600 font-normal">Destinazione {activeInfo.destination}</span>
          </div>

          <div className="flex flex-wrap items-center gap-y-2 gap-x-4 text-xs sm:text-sm text-stone-600">
            <div className="flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#C5A059] shrink-0" />
              <span>
                Ritrovo ore <strong>{activeInfo.timeMeeting}</strong> · Partenza ore <strong>{activeInfo.timeDeparture}</strong>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#C5A059] shrink-0" />
              <span>{activeInfo.locationMeeting}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <a
            href={activeInfo.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-700 bg-white border border-[#E2DBD0] hover:border-[#DFBD69] rounded-lg hover:bg-stone-50 transition-colors shadow-2xs"
          >
            <Navigation className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>Apri Mappa</span>
          </a>
        </div>
      </div>
    </section>
  );
};

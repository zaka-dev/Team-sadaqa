import React from 'react';
import { Calendar, Clock, Flag, MapPin, Target, ExternalLink } from 'lucide-react';
import { DistributionInfo } from '../types/index.ts';

interface AutoDistributionCardProps {
  distributionInfo: DistributionInfo;
  formattedDate: string;
  isToday: boolean;
  volunteerCount: number;
}

export const AutoDistributionCard: React.FC<AutoDistributionCardProps> = ({
  distributionInfo,
  formattedDate,
  isToday,
  volunteerCount,
}) => {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F3523] via-[#14422D] to-[#0A2619] text-white p-4 sm:p-5 shadow-[0_4px_20px_rgba(15,53,35,0.18)] border border-[#215E41] h-full flex flex-col justify-between">
      {/* Background Milan Duomo Silhouette */}
      <svg
        className="absolute right-0 bottom-0 h-32 sm:h-36 w-auto opacity-20 pointer-events-none text-emerald-200"
        viewBox="0 0 200 160"
        fill="currentColor"
        aria-hidden="true"
      >
        {/* Stylized Duomo di Milano spires & facade */}
        <polygon points="100,10 95,50 105,50" />
        <circle cx="100" cy="8" r="3" />
        <polygon points="80,30 77,70 83,70" />
        <polygon points="120,30 117,70 123,70" />
        <polygon points="65,45 62,80 68,80" />
        <polygon points="135,45 132,80 138,80" />
        <polygon points="50,60 48,90 52,90" />
        <polygon points="150,60 148,90 152,90" />
        <polygon points="35,75 33,100 37,100" />
        <polygon points="165,75 163,100 167,100" />
        {/* Main facade structure */}
        <path d="M 20 160 L 20 100 L 40 85 L 60 70 L 80 55 L 100 35 L 120 55 L 140 70 L 160 85 L 180 100 L 180 160 Z" opacity="0.6" />
        {/* Arches & Rose Windows */}
        <circle cx="100" cy="85" r="12" fill="#0A2619" />
        <circle cx="100" cy="85" r="9" fill="currentColor" opacity="0.4" />
        <path d="M 90 160 L 90 120 A 10 10 0 0 1 110 120 L 110 160 Z" fill="#0A2619" />
        <path d="M 55 160 L 55 130 A 7 7 0 0 1 69 130 L 69 160 Z" fill="#0A2619" />
        <path d="M 131 160 L 131 130 A 7 7 0 0 1 145 130 L 145 160 Z" fill="#0A2619" />
      </svg>

      {/* Top Header Row */}
      <div className="relative z-10 flex items-start justify-between gap-2.5 mb-3.5">
        <div className="flex items-start gap-2.5 min-w-0">
          {/* Calendar Box */}
          <div className="w-10 h-10 rounded-xl bg-[#236345]/80 border border-[#3A8561]/60 flex items-center justify-center shrink-0 shadow-inner">
            <Calendar className="w-5 h-5 text-emerald-200" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-[15px] sm:text-lg font-extrabold tracking-tight text-white leading-tight whitespace-nowrap">
                {distributionInfo.fullTitle}
              </h2>
              {isToday && (
                <span className="text-[9px] font-extrabold tracking-wider uppercase px-1.5 py-0.5 rounded-full bg-emerald-400 text-stone-950">
                  Stasera
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-[#F4E9CD] text-[#5C450C] font-extrabold text-[11px] shadow-2xs whitespace-nowrap">
                {distributionInfo.destination}
              </span>
              <span className="text-[11px] sm:text-xs text-emerald-100/90 font-medium whitespace-nowrap">
                {formattedDate}
              </span>
            </div>
          </div>
        </div>

        {/* Small external map link */}
        <a
          href={distributionInfo.mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="relative z-10 inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-100 bg-[#1D5139]/80 hover:bg-[#286B4C] border border-[#3B825E] rounded-lg transition-colors shrink-0"
        >
          <span>Mappa</span>
          <ExternalLink className="w-3 h-3 text-emerald-300" />
        </a>
      </div>

      {/* 4-Item Grid of Logistics */}
      <div className="relative z-10 grid grid-cols-2 gap-2 pt-2.5 border-t border-emerald-800/60 text-xs sm:text-sm">
        {/* Incontro */}
        <div className="flex items-center gap-2 text-emerald-100">
          <Clock className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="text-xs text-emerald-200/90 truncate">
            Incontro: <strong className="text-white">{distributionInfo.timeMeeting}</strong>
          </span>
        </div>

        {/* Partenza */}
        <div className="flex items-center gap-2 text-emerald-100">
          <Flag className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="text-xs text-emerald-200/90 truncate">
            Partenza: <strong className="text-white">{distributionInfo.timeDeparture}</strong>
          </span>
        </div>

        {/* Luogo */}
        <div className="flex items-center gap-2 text-emerald-100">
          <MapPin className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="text-xs text-emerald-200/90 truncate">
            {distributionInfo.locationMeeting.replace(', Milano', '')}
          </span>
        </div>

        {/* Obiettivo */}
        <div className="flex items-center gap-2 text-emerald-100">
          <Target className="w-4 h-4 text-[#E6CA78] shrink-0" />
          <span className="text-xs text-emerald-200/90 truncate">
            Obiettivo: <strong className="text-[#FFDF78] font-bold">40 panini</strong>
          </span>
        </div>
      </div>
    </section>
  );
};

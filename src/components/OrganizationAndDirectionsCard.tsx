import React from 'react';
import { HelpCircle, MessageCircle, ExternalLink, MapPin, Navigation } from 'lucide-react';
import { DistributionInfo } from '../types/index.ts';
import { buildWhatsAppUrl } from '../utils/distributionLogic.ts';

interface OrganizationAndDirectionsCardProps {
  distributionInfo: DistributionInfo;
  whatsappPhone: string;
  onOpenFaq: () => void;
}

export const OrganizationAndDirectionsCard: React.FC<
  OrganizationAndDirectionsCardProps
> = ({ distributionInfo, whatsappPhone, onOpenFaq }) => {
  const whatsappUrl = buildWhatsAppUrl(whatsappPhone, distributionInfo.fullTitle);

  return (
    <div className="space-y-4">
      {/* Tablo-inspired Organization / Support Card with 2 Pill Actions */}
      <section className="bg-white border border-[#EAE4D7] rounded-2xl p-4 sm:p-5 shadow-[0_2px_10px_rgba(0,0,0,0.025)] space-y-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full overflow-hidden bg-white border border-[#DFBD69]/50 flex items-center justify-center shrink-0 shadow-2xs">
            <img
              src="/assets/aistudio/logo_d02f893a.jpg"
              alt="Team Sadaqa Milano"
              className="w-full h-full object-contain p-1"
              referrerPolicy="no-referrer"
            />
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-extrabold text-stone-900 tracking-tight truncate">
              Team Sadaqa Milano
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Adesioni entro le {distributionInfo.deadline} · Solidarietà di strada
            </p>
          </div>
        </div>

        {/* Two side-by-side Tablo-style rounded pill buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onOpenFaq}
            className="min-h-[44px] px-4 py-2 rounded-full bg-[#F7F4EC] hover:bg-[#EFE9DB] border border-[#EAE3D4] text-stone-800 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <HelpCircle className="w-4 h-4 text-[#8C6914] shrink-0" />
            <span>FAQ & Guida</span>
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 py-2 rounded-full bg-[#F7F4EC] hover:bg-[#EAF6EE] border border-[#EAE3D4] hover:border-emerald-200 text-stone-800 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 text-[#16A34A] shrink-0" />
            <span>WhatsApp</span>
          </a>
        </div>
      </section>

      {/* Tablo-inspired "Indicazioni" Section with Stylized Map Card */}
      <section className="space-y-2.5">
        <div className="px-1">
          <h3 className="text-base font-extrabold text-stone-900 tracking-tight">
            Indicazioni
          </h3>
          <div className="flex items-center justify-between gap-2 text-xs text-stone-500 mt-0.5">
            <span className="truncate">{distributionInfo.locationMeeting}</span>
            <span className="whitespace-nowrap shrink-0 text-[#14532D] font-semibold">
              → {distributionInfo.destination}
            </span>
          </div>
        </div>

        <a
          href={distributionInfo.mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Apri indicazioni su Google Maps per ${distributionInfo.locationMeeting}`}
          className="block relative overflow-hidden rounded-2xl border border-[#E5DEC9] bg-[#F5F3EC] shadow-[0_2px_10px_rgba(0,0,0,0.03)] group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D]"
        >
          {/* Crisp Light-Mode Stylized Map of Viale Brianza 36, Milano */}
          <svg
            viewBox="0 0 420 175"
            className="w-full h-40 sm:h-44 block"
            role="img"
            aria-label="Mappa del ritrovo in Viale Brianza 36, Milano"
          >
            {/* Base map terrain */}
            <rect width="420" height="175" fill="#F4F1E8" />

            {/* Soft green park blocks (Giardini / Loreto area) */}
            <path d="M0 0 H110 L95 62 H0 Z" fill="#E3EFE5" />
            <path d="M310 105 H420 V175 H295 Z" fill="#E3EFE5" />
            <rect x="245" y="12" width="58" height="36" rx="8" fill="#E8F1E9" />

            {/* Secondary city blocks */}
            <rect x="122" y="18" width="96" height="40" rx="6" fill="#ECE8DC" />
            <rect x="25" y="92" width="84" height="58" rx="6" fill="#ECE8DC" />
            <rect x="148" y="110" width="110" height="48" rx="6" fill="#ECE8DC" />
            <rect x="318" y="18" width="82" height="65" rx="6" fill="#ECE8DC" />

            {/* Major arteries */}
            <path
              d="M-10 135 L130 98 L270 65 L430 28"
              stroke="#FFFFFF"
              strokeWidth="12"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M-10 135 L130 98 L270 65 L430 28"
              stroke="#E6DEC8"
              strokeWidth="1.2"
              strokeLinecap="round"
              fill="none"
            />

            {/* Viale Brianza highlighted route line */}
            <path
              d="M110 -5 L155 78 L215 180"
              stroke="#FFFFFF"
              strokeWidth="11"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M110 -5 L155 78 L215 180"
              stroke="#DFBD69"
              strokeWidth="3"
              strokeDasharray="6 4"
              strokeLinecap="round"
              fill="none"
            />

            {/* Cross streets */}
            <path
              d="M275 -5 L245 180"
              stroke="#FFFFFF"
              strokeWidth="7"
              fill="none"
            />
            <path
              d="M10 68 L420 96"
              stroke="#FFFFFF"
              strokeWidth="6"
              fill="none"
            />

            {/* Subtle Milan street labels */}
            <text
              x="22"
              y="52"
              fill="#6B7C6E"
              fontSize="9"
              fontWeight="600"
              fontFamily="sans-serif"
            >
              Centrale FS
            </text>
            <text
              x="294"
              y="62"
              fill="#78716C"
              fontSize="9"
              fontWeight="600"
              fontFamily="sans-serif"
            >
              P.le Loreto
            </text>
            <text
              x="174"
              y="148"
              fill="#78716C"
              fontSize="9.5"
              fontWeight="700"
              fontFamily="sans-serif"
            >
              Viale Brianza
            </text>
            <text
              x="28"
              y="124"
              fill="#8C857B"
              fontSize="8.5"
              fontWeight="600"
              fontFamily="sans-serif"
            >
              Via Venini
            </text>

            {/* Location Pin Halo */}
            <circle cx="164" cy="84" r="22" fill="#DFBD69" fillOpacity="0.22" />
            <circle cx="164" cy="84" r="12" fill="#14532D" fillOpacity="0.14" />

            {/* Tablo-inspired Bold Gold Location Pin */}
            <g transform="translate(164, 84)">
              <path
                d="M0 0 C-11 -11 -16 -20 -16 -28 C-16 -37 -9 -44 0 -44 C9 -44 16 -37 16 -28 C16 -20 11 -11 0 0 Z"
                fill="#DFBD69"
                stroke="#14532D"
                strokeWidth="2.2"
              />
              <circle cx="0" cy="-28" r="5.5" fill="#FFFFFF" />
            </g>
          </svg>

          {/* Top-left floating address label */}
          <div className="absolute top-3 left-3 bg-white/95 backdrop-blur-xs border border-[#EAE4D7] rounded-xl px-2.5 py-1.5 shadow-xs flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#14532D] shrink-0" />
            <span className="text-[11px] font-bold text-stone-800">
              Viale Brianza 36 · ore {distributionInfo.timeMeeting}
            </span>
          </div>

          {/* Bottom-right floating action button */}
          <div className="absolute bottom-3 right-3 bg-[#14532D] group-hover:bg-[#0F3F22] text-white rounded-full px-3 py-1.5 shadow-md flex items-center gap-1.5 text-[11px] font-bold transition-colors">
            <Navigation className="w-3 h-3 text-[#FFDF78]" />
            <span>Apri Mappa</span>
            <ExternalLink className="w-3 h-3 opacity-80" />
          </div>
        </a>
      </section>
    </div>
  );
};

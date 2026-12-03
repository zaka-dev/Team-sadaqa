import React from 'react';
import {
  ArrowLeft,
  Edit3,
  Trash2,
  Check,
  ShoppingBag,
  Heart,
  Plus,
} from 'lucide-react';
import { Pledge, ProductItem } from '../types/index.ts';
import {
  getVolunteerInitials,
  getVolunteerAvatarTone,
} from '../utils/distributionLogic.ts';

interface ParticipantsScreenProps {
  pledges: Pledge[];
  products: ProductItem[];
  distributionTitle: string;
  formattedDate: string;
  userTokens: string[];
  onBack: () => void;
  onEditPledge: (pledge: Pledge) => void;
  onDeletePledge: (pledgeId: string) => Promise<void>;
  onOpenPledge: () => void;
}

export const ParticipantsScreen: React.FC<ParticipantsScreenProps> = ({
  pledges,
  products,
  distributionTitle,
  formattedDate,
  userTokens,
  onBack,
  onEditPledge,
  onDeletePledge,
  onOpenPledge,
}) => {
  const essentialIds = new Set(
    products.filter((p) => p.category === 'essential').map((p) => p.id)
  );

  return (
    <div className="space-y-4">
      {/* Tablo-inspired Top Back Bar */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Torna alla distribuzione"
          className="min-h-[44px] min-w-[44px] rounded-full bg-white border border-[#EAE4D7] hover:bg-[#FAF7F0] flex items-center justify-center text-stone-800 transition-colors cursor-pointer shadow-2xs shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="text-center min-w-0">
          <h2 className="text-lg font-extrabold text-stone-900 tracking-tight">
            Partecipanti
          </h2>
          <p className="text-xs text-stone-500 truncate">
            {formattedDate} · {pledges.length}{' '}
            {pledges.length === 1 ? 'volontario' : 'volontari'}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenPledge}
          aria-label="Aggiungi il tuo contributo"
          className="min-h-[44px] min-w-[44px] rounded-full bg-[#14532D] hover:bg-[#0F3F22] text-white flex items-center justify-center transition-colors cursor-pointer shadow-2xs shrink-0"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {/* Main White Card Container with Clean Hairline Rows */}
      <section className="bg-white border border-[#EAE4D7] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(0,0,0,0.025)]">
        {pledges.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-[#FAF6EC] border border-[#DFBD69]/40 flex items-center justify-center mx-auto">
              <Heart className="w-5 h-5 text-[#C5A059]" />
            </div>
            <div>
              <p className="text-sm font-bold text-stone-900">
                Nessun partecipante registrato
              </p>
              <p className="text-xs text-stone-500 mt-1">
                Segna in meno di 30 secondi cosa porterai a questa distribuzione.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPledge}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#DFBD69] hover:bg-[#D5AE4E] text-[#1A1610] font-bold text-xs cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Segna cosa porti</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#F2EDE3]">
            {pledges.map((pledge) => {
              const isOwner = Boolean(
                pledge.userToken && userTokens.includes(pledge.userToken)
              );
              const initials = getVolunteerInitials(
                pledge.volunteerName,
                pledge.isAnonymous
              );
              const tone = getVolunteerAvatarTone(
                pledge.id + pledge.volunteerName,
                pledge.isAnonymous
              );

              const bringsEssential = pledge.items.some((it) =>
                essentialIds.has(it.productId)
              );

              const isPresenceOnly =
                pledge.items.length > 0 &&
                pledge.items.every((it) => it.productId === 'presence-only');

              const itemsSummary = isPresenceOnly
                ? 'Presente alla distribuzione'
                : pledge.items
                    .filter((it) => Number(it.quantity) > 0 && it.productId !== 'presence-only')
                    .map((it) => `${it.quantity} ${it.productName}`)
                    .join(' · ') || 'Presente alla distribuzione';

              const totalUnits = pledge.items
                .filter((it) => it.productId !== 'presence-only')
                .reduce((acc, it) => acc + (Number(it.quantity) || 0), 0);

              return (
                <div
                  key={pledge.id}
                  className={`px-4 py-3.5 flex items-center justify-between gap-3.5 transition-colors ${
                    isOwner ? 'bg-[#FCFBF7]' : 'bg-white'
                  }`}
                >
                  {/* Left: Tablo-style large circular avatar with bottom-right mini badge */}
                  <div className="relative shrink-0">
                    <div
                      className={`w-12 h-12 rounded-full ${tone.bg} ${tone.text} flex items-center justify-center text-sm font-extrabold tracking-tight ${
                        isOwner ? 'ring-2 ring-[#DFBD69] ring-offset-2' : ''
                      }`}
                    >
                      {initials}
                    </div>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full ring-2 ring-white flex items-center justify-center ${
                        bringsEssential
                          ? 'bg-[#15803D] text-white'
                          : 'bg-[#DFBD69] text-[#1C1814]'
                      }`}
                      title={bringsEssential ? 'Porta essenziali' : 'Porta altri alimenti'}
                    >
                      {bringsEssential ? (
                        <Check className="w-3 h-3 stroke-[3]" />
                      ) : (
                        <ShoppingBag className="w-2.5 h-2.5 stroke-[2.5]" />
                      )}
                    </span>
                  </div>

                  {/* Middle: Name, items brought, status/notes */}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[15px] font-bold text-stone-900 leading-snug truncate">
                        {pledge.isAnonymous
                          ? 'Volontario anonimo'
                          : pledge.volunteerName}
                      </span>
                      {isOwner && (
                        <span className="text-xs font-semibold text-[#8C6914]">
                          · Tu
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-medium text-stone-700 leading-relaxed">
                      {itemsSummary}
                    </p>

                    <div className="flex items-center gap-1.5 text-[11px] text-stone-500">
                      <span className="text-[#15803D] font-semibold">
                        {pledge.pendingSheetSync ? 'In attesa di sync' : 'Confermato'}
                      </span>
                      {totalUnits > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {totalUnits} {totalUnits === 1 ? 'articolo' : 'articoli'}
                          </span>
                        </>
                      )}
                      {pledge.notes && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="italic truncate">
                            «{pledge.notes}»
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Right: Edit / Delete actions for owner */}
                  {isOwner ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditPledge(pledge)}
                        aria-label={`Modifica impegno di ${pledge.volunteerName}`}
                        title="Modifica"
                        className="min-h-[40px] min-w-[40px] rounded-full hover:bg-[#F5EFE0] text-[#8C6914] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onDeletePledge(pledge.id);
                        }}
                        aria-label={`Annulla impegno di ${pledge.volunteerName}`}
                        title="Annulla"
                        className="min-h-[40px] min-w-[40px] rounded-full hover:bg-rose-50 text-stone-400 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

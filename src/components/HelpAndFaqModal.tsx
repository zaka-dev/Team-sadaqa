import React, { useState } from 'react';
import { X, HelpCircle, Video, MessageCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { buildWhatsAppUrl } from '../utils/distributionLogic.ts';

interface HelpAndFaqModalProps {
  isOpen: boolean;
  onClose: () => void;
  whatsappPhone: string;
  videoGuideUrl: string;
  currentDayTitle: string;
}

export const HelpAndFaqModal: React.FC<HelpAndFaqModalProps> = ({
  isOpen,
  onClose,
  whatsappPhone,
  videoGuideUrl,
  currentDayTitle,
}) => {
  const [activeTab, setActiveTab] = useState<'faq' | 'video'>('faq');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  if (!isOpen) return null;

  const faqs = [
    {
      q: 'Perché il pane deve essere espressamente "senza alcol"?',
      a: 'Molti pani in cassetta industriali utilizzano l\'alcol etilico come conservante per mantenere la morbidezza. Per garantire cibo puro e conforme all\'etica Halal a tutti i destinatari, chiediamo pane fresco di fornaio (pagnotte, baguette, ciabatte) oppure confezioni industriali che indichino chiaramente l\'assenza di alcol trattato in superficie.',
    },
    {
      q: 'Quali affettati e formaggi sono adatti?',
      a: 'Tutti gli affettati devono essere certificati Halal (ad esempio fesa di tacchino, petto di pollo o salame di bovino halal in vaschette sigillate). Per il formaggio consigliamo le classiche confezioni da 7 o più fette pratiche da dividere nei panini.',
    },
    {
      q: 'Come sono organizzati gli orari e il ritrovo?',
      a: 'Il ritrovo è fissato alle ore 19:00 a Viale Brianza 36, Milano. Dalle 19:00 alle 19:30 assembliamo i sacchetti e carichiamo le auto. Alle 19:30 si parte puntuali per raggiungere San Babila (Mercoledì) oppure Stazione Centrale e Piazza della Repubblica (Venerdì).',
    },
    {
      q: 'Posso portare prodotti non presenti nella lista?',
      a: 'Certamente! I volontari hanno piena libertà. Se desideri portare latte, datteri, torte fatte in casa, tè caldo nei termos, succhi speciali o coperte/indumenti, puoi segnarlo premendo "+ Altro prodotto non in lista".',
    },
    {
      q: 'È obbligatorio registrarsi o avere un account?',
      a: 'No! Team Sadaqa ha eliminato ogni login o password per i volontari: basta digitare il proprio nome (o trovarlo tra i suggerimenti) e confermare in pochi secondi.',
    },
  ];

  const whatsappUrl = buildWhatsAppUrl(whatsappPhone, currentDayTitle);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-2xl w-full overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.12)] border border-[#EAE3D4] my-auto flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="bg-[#FAF9F5] px-5 py-4 border-b border-[#EFE9DF] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#FAF5E8] border border-[#DFBD69]/30 text-[#8C6914]">
              <HelpCircle className="w-5 h-5 text-[#C5A059]" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-stone-900">Guida & Domande Frequenti</h2>
              <p className="text-xs text-stone-500">Tutto ciò che c&apos;è da sapere sulle distribuzioni Team Sadaqa</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="flex border-b border-[#EFE9DF] px-5 pt-3 bg-white shrink-0 gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('faq')}
            className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'faq'
                ? 'border-[#DFBD69] text-[#8C6914]'
                : 'border-transparent text-stone-400 hover:text-stone-800'
            }`}
          >
            <HelpCircle className="w-4 h-4 text-[#C5A059]" />
            <span>Domande Frequenti (FAQ)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('video')}
            className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'video'
                ? 'border-[#DFBD69] text-[#8C6914]'
                : 'border-transparent text-stone-400 hover:text-stone-800'
            }`}
          >
            <Video className="w-4 h-4 text-[#C5A059]" />
            <span>Video Guida & Svolgimento</span>
          </button>
        </div>

        {/* Content body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {activeTab === 'faq' ? (
            <div className="space-y-3">
              {faqs.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={idx}
                    className="border border-[#EAE3D4] rounded-2xl overflow-hidden transition-all bg-white"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="w-full text-left p-4 flex items-center justify-between gap-3 hover:bg-[#FAF9F5] transition-colors cursor-pointer"
                    >
                      <span className="font-bold text-stone-900 text-sm">{faq.q}</span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-[#C5A059] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-stone-400 shrink-0" />
                      )}
                    </button>
                    {isOpen && (
                      <div className="p-4 pt-0 text-xs sm:text-sm text-stone-600 leading-relaxed border-t border-[#F2ECE0] bg-[#FAF9F6]">
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Visual Workflow Cards */}
              <div className="bg-[#FAF9F5] p-4 rounded-2xl border border-[#DFBD69]/30 space-y-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C6914] block">
                  Il ciclo della serata in 4 passi
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-white rounded-xl border border-[#EAE3D4]">
                    <span className="font-extrabold text-[#8C6914] block text-sm mb-1">
                      1. Entro le 18:00
                    </span>
                    <p className="text-stone-600">
                      I volontari indicano cosa portano. I coordinatori monitorano le scorte mancanti.
                    </p>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-[#EAE3D4]">
                    <span className="font-extrabold text-[#8C6914] block text-sm mb-1">
                      2. Ore 19:00 - Ritrovo
                    </span>
                    <p className="text-stone-600">
                      Tutti a Viale Brianza 36 Milano. Si assemblano panini e sacchetti con cura.
                    </p>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-[#EAE3D4]">
                    <span className="font-extrabold text-[#8C6914] block text-sm mb-1">
                      3. Ore 19:30 - Partenza
                    </span>
                    <p className="text-stone-600">
                      Si parte in gruppo con auto condivise verso la destinazione prevista della serata.
                    </p>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-[#EAE3D4]">
                    <span className="font-extrabold text-[#8C6914] block text-sm mb-1">
                      4. Distribuzione di Cuore
                    </span>
                    <p className="text-stone-600">
                      Incontro con i fratelli per strada: un sorriso sincero e il pasto caldo.
                    </p>
                  </div>
                </div>
              </div>

              {/* Video Player */}
              <div className="rounded-2xl overflow-hidden border border-[#EAE3D4] bg-stone-900 aspect-video relative flex items-center justify-center">
                {videoGuideUrl && videoGuideUrl.includes('youtube') ? (
                  <iframe
                    src={videoGuideUrl}
                    title="Video Guida Team Sadaqa"
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <div className="text-center p-6 text-stone-300">
                    <Video className="w-12 h-12 text-[#DFBD69] mx-auto mb-2" />
                    <p className="text-sm font-semibold text-white">Video Tutorial Distribuzioni</p>
                    <p className="text-xs text-stone-400 mt-1">
                      Come prepariamo i sacchetti e come si svolge l&apos;uscita serale.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer with WhatsApp CTA */}
        <div className="p-4 bg-[#FAF9F5] border-t border-[#EFE9DF] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-stone-500 text-center sm:text-left">
            Hai ancora dubbi o vuoi parlare con il coordinatore?
          </span>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white hover:bg-[#FAF8F3] text-stone-900 border border-[#DFBD69]/60 font-bold text-xs sm:text-sm shadow-2xs transition-colors cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 text-[#25D366]" />
            <span>Scrivi su WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
};

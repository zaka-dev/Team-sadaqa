import React from 'react';
import { FileSpreadsheet, AlertTriangle, Check, X } from 'lucide-react';

export interface SheetConfirmSummary {
  title: string;
  description: string;
  spreadsheetTitle: string;
  tabName: string;
  changes: string[];
  confirmLabel: string;
  variant?: 'default' | 'danger';
}

interface SheetConfirmDialogProps {
  isOpen: boolean;
  summary: SheetConfirmSummary | null;
  isSubmitting: boolean;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}

export const SheetConfirmDialog: React.FC<SheetConfirmDialogProps> = ({
  isOpen,
  summary,
  isSubmitting,
  onConfirm,
  onCancel,
}) => {
  if (!isOpen || !summary) return null;

  const isDanger = summary.variant === 'danger';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-confirm-title"
      className="fixed inset-0 z-[60] bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={() => {
        if (!isSubmitting) onCancel();
      }}
    >
      <div
        className="bg-white w-full max-w-md rounded-3xl border border-[#EAE3D4] shadow-[0_12px_40px_rgba(0,0,0,0.16)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#FAF9F5] border-b border-[#EFE9DF] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isDanger
                  ? 'bg-rose-50 border border-rose-200 text-rose-700'
                  : 'bg-[#EEF6F1] border border-[#14532D]/20 text-[#14532D]'
              }`}
            >
              {isDanger ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
            </div>
            <h3
              id="sheet-confirm-title"
              className="text-sm sm:text-base font-extrabold text-stone-900 truncate"
            >
              {summary.title}
            </h3>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            aria-label="Chiudi finestra di conferma"
            className="w-9 h-9 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-800 flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">
            {summary.description}
          </p>

          <div className="rounded-2xl bg-[#FAF9F5] border border-[#EAE4D7] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-stone-500">Documento</span>
              <span className="font-bold text-stone-900 truncate">
                {summary.spreadsheetTitle}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-stone-500">Scheda</span>
              <span className="font-semibold text-[#14532D] truncate">
                {summary.tabName}
              </span>
            </div>

            {summary.changes.length > 0 && (
              <div className="pt-2 border-t border-[#EAE4D7] space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wide text-stone-500 block">
                  Modifiche previste
                </span>
                <ul className="space-y-1 text-xs text-stone-800">
                  {summary.changes.map((line, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="text-[#14532D] font-bold">•</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <p className="text-[11px] text-stone-500 leading-relaxed">
            Le formule del Google Sheet (totali e quantità rimanenti) rimangono protette e si aggiorneranno automaticamente.
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onCancel}
              className="min-h-[44px] px-4 py-2 rounded-full border border-[#E2DBD0] bg-white hover:bg-stone-50 text-stone-700 font-semibold text-xs sm:text-sm cursor-pointer disabled:opacity-40"
            >
              Annulla
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onConfirm}
              className={`min-h-[44px] px-5 py-2 rounded-full font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                isDanger
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-[#14532D] hover:bg-[#0F3F22] text-white'
              }`}
            >
              <Check className="w-4 h-4" />
              <span>{isSubmitting ? 'Aggiornamento...' : summary.confirmLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

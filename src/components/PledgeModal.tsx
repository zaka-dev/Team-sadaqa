import React, { useState, useEffect, useRef } from 'react';
import { X, Plus, Minus, Trash2, Check, Sparkles, User, ShieldCheck } from 'lucide-react';
import { DistributionDay, ProductItem, Pledge, PledgeItem } from '../types/index.ts';

interface PledgeModalProps {
  isOpen: boolean;
  onClose: () => void;
  distributionDay: DistributionDay;
  distributionTitle: string;
  products: ProductItem[];
  editingPledge?: Pledge | null;
  initialItem?: { productId: string; productName: string } | null;
  openCustomMode?: boolean;
  onSavePledge: (pledgeData: {
    id?: string;
    distributionId: DistributionDay;
    volunteerName: string;
    isAnonymous: boolean;
    items: PledgeItem[];
    notes?: string;
    volunteerId?: string;
  }) => Promise<boolean>;
  onDeletePledge?: (pledgeId: string) => Promise<void>;
}

export const PledgeModal: React.FC<PledgeModalProps> = ({
  isOpen,
  onClose,
  distributionDay,
  distributionTitle,
  products,
  editingPledge,
  initialItem,
  openCustomMode = false,
  onSavePledge,
  onDeletePledge,
}) => {
  const [volunteerName, setVolunteerName] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [selectedItems, setSelectedItems] = useState<PledgeItem[]>([]);
  const [notes, setNotes] = useState('');
  const [suggestions, setSuggestions] = useState<{ id: string; displayName: string }[]>([]);
  const [selectedVolunteerId, setSelectedVolunteerId] = useState<string | undefined>();
  const [isSearching, setIsSearching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Custom product inputs
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customQuantity, setCustomQuantity] = useState(1);
  const [customUnit, setCustomUnit] = useState('pz');

  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    setErrorMessage('');
    setCustomName('');
    setCustomQuantity(1);
    if (editingPledge) {
      setVolunteerName(editingPledge.volunteerName);
      setIsAnonymous(editingPledge.isAnonymous);
      setSelectedItems(
        editingPledge.items.filter((it) => it.productId !== 'presence-only')
      );
      setNotes(editingPledge.notes || '');
      setSelectedVolunteerId(editingPledge.volunteerId);
      setShowCustomInput(false);
    } else {
      const cachedName = localStorage.getItem('sadaqa_volunteer_name') || '';
      const cachedVolunteerId = localStorage.getItem('sadaqa_volunteer_id') || undefined;
      setVolunteerName(cachedName);
      setSelectedVolunteerId(cachedVolunteerId);
      setIsAnonymous(false);
      setNotes('');

      if (openCustomMode) {
        setSelectedItems([]);
        setShowCustomInput(true);
      } else if (initialItem) {
        const matchedProd = products.find((p) => p.id === initialItem.productId);
        setSelectedItems([
          {
            productId: initialItem.productId,
            productName: matchedProd?.name || initialItem.productName,
            quantity: 1,
            unit: matchedProd?.unit || 'pz',
          },
        ]);
        setShowCustomInput(false);
      } else {
        setShowCustomInput(false);
        const bread = products.find((p) => p.name.toLowerCase().includes('pane'));
        if (bread) {
          setSelectedItems([
            {
              productId: bread.id,
              productName: bread.name,
              quantity: 5,
              unit: bread.unit,
            },
          ]);
        } else {
          setSelectedItems([]);
        }
      }
    }
  }, [isOpen, editingPledge, initialItem, openCustomMode, products]);

  const handleNameChange = (val: string) => {
    setVolunteerName(val);
    setSelectedVolunteerId(undefined);

    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);

    if (val.trim().length >= 1) {
      setIsSearching(true);
      searchTimeoutRef.current = setTimeout(async () => {
        try {
          const res = await fetch(`/api/volunteers-suggest?q=${encodeURIComponent(val)}`);
          if (res.ok) {
            const data = await res.json();
            setSuggestions(data);
          }
        } catch (err) {
          console.error(err);
        } finally {
          setIsSearching(false);
        }
      }, 200);
    } else {
      setSuggestions([]);
      setIsSearching(false);
    }
  };

  const handleSelectSuggestion = (s: { id: string; displayName: string }) => {
    setVolunteerName(s.displayName);
    setSelectedVolunteerId(s.id);
    setSuggestions([]);
    localStorage.setItem('sadaqa_volunteer_name', s.displayName);
    localStorage.setItem('sadaqa_volunteer_id', s.id);
  };

  const toggleCatalogItem = (product: ProductItem) => {
    const existingIndex = selectedItems.findIndex((it) => it.productId === product.id);
    if (existingIndex !== -1) {
      setSelectedItems(selectedItems.filter((_, idx) => idx !== existingIndex));
    } else {
      const defaultQty = product.category === 'essential' ? 2 : 1;
      setSelectedItems([
        ...selectedItems,
        {
          productId: product.id,
          productName: product.name,
          quantity: defaultQty,
          unit: product.unit,
        },
      ]);
    }
  };

  const updateItemQuantity = (productId: string, delta: number) => {
    setSelectedItems((prev) =>
      prev.map((it) => {
        if (it.productId === productId) {
          const newQty = Math.max(1, (it.quantity || 1) + delta);
          return { ...it, quantity: newQty };
        }
        return it;
      })
    );
  };

  const setItemQuantityExact = (productId: string, qty: number) => {
    const safeQty = Math.max(1, qty || 1);
    setSelectedItems((prev) =>
      prev.map((it) => (it.productId === productId ? { ...it, quantity: safeQty } : it))
    );
  };

  const removeItem = (productId: string) => {
    setSelectedItems((prev) => prev.filter((it) => it.productId !== productId));
  };

  const handleAddCustomProduct = () => {
    if (!customName.trim()) return;
    const customId = 'custom-' + Date.now();
    setSelectedItems((prev) => [
      ...prev,
      {
        productId: customId,
        productName: customName.trim(),
        quantity: Math.max(1, customQuantity),
        unit: customUnit || 'pz',
        isCustom: true,
      },
    ]);
    setCustomName('');
    setCustomQuantity(1);
    setShowCustomInput(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!volunteerName.trim()) {
      setErrorMessage('Inserisci il tuo nome (o selezionalo dai suggerimenti).');
      return;
    }

    if (selectedItems.length === 0) {
      setErrorMessage('Seleziona almeno un prodotto da portare.');
      return;
    }

    setIsSubmitting(true);
    try {
      localStorage.setItem('sadaqa_volunteer_name', volunteerName.trim());
      if (selectedVolunteerId) {
        localStorage.setItem('sadaqa_volunteer_id', selectedVolunteerId);
      }

      const didSave = await onSavePledge({
        id: editingPledge?.id,
        distributionId: distributionDay,
        volunteerName: volunteerName.trim(),
        isAnonymous,
        items: selectedItems,
        notes: notes.trim(),
        volunteerId: selectedVolunteerId,
      });

      if (didSave) {
        onClose();
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Errore durante il salvataggio.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.12)] border border-[#EAE3D4] my-auto"
      >
        {/* Header */}
        <div className="bg-[#FAF9F5] px-5 py-4 border-b border-[#EFE9DF] flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#8C6914] bg-[#FAF5E8] border border-[#DFBD69]/30 px-2 py-0.5 rounded">
              {distributionTitle}
            </span>
            <h2 className="text-lg font-bold text-stone-900 mt-1">
              {editingPledge ? 'Modifica il tuo impegno' : 'Cosa porti alla distribuzione?'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col max-h-[85vh]">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold">
                {errorMessage}
              </div>
            )}

            {/* STEP 1: Volunteer Name with Autocomplete */}
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">
                1. Il tuo Nome o Iniziale <span className="text-[#B8860B]">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#C5A059]" />
                <input
                  type="text"
                  value={volunteerName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Es. Zakariya K. o Amina (inizia a digitare)"
                  autoComplete="off"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-[#E2DBD0] bg-white focus:border-[#DFBD69] focus:ring-2 focus:ring-[#DFBD69]/30 outline-none transition-all"
                />
                {isSearching && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-stone-400">
                    Cerca...
                  </span>
                )}
              </div>

              {/* Suggestions Dropdown */}
              {suggestions.length > 0 && (
                <div className="mt-1.5 p-2 bg-white rounded-xl border border-[#DFBD69]/50 shadow-md space-y-1 max-h-36 overflow-y-auto">
                  <span className="text-[10px] font-semibold text-stone-400 px-2 block">
                    Suggerimenti dall&apos;anagrafica volontari:
                  </span>
                  {suggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelectSuggestion(s)}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold text-stone-800 hover:bg-[#FAF7F0] flex items-center justify-between cursor-pointer"
                    >
                      <span>{s.displayName}</span>
                      <span className="text-[10px] font-semibold text-[#8C6914] bg-[#FAF5E8] border border-[#DFBD69]/30 px-1.5 py-0.5 rounded">
                        Seleziona
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Anonymous Toggle */}
              <label className="flex items-center gap-2 mt-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="w-4 h-4 accent-[#DFBD69] text-[#DFBD69] rounded border-stone-300"
                />
                <span className="text-xs text-stone-600 font-medium">
                  Rendi anonimo il mio nome nella lista pubblica (apparirà come &ldquo;Volontario anonimo&rdquo;)
                </span>
              </label>
            </div>

            {/* STEP 2: Products Selection */}
            <div className="pt-2 border-t border-[#F2EDE4]">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-stone-800">
                  2. Scegli cosa portare <span className="text-[#B8860B]">*</span>
                </label>
                <span className="text-[11px] text-stone-400">
                  Piena libertà di quantità
                </span>
              </div>

              {/* Quick Catalog Badges */}
              <div className="flex flex-wrap gap-1.5 mb-3">
                {products.map((p) => {
                  const isSelected = selectedItems.some((it) => it.productId === p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleCatalogItem(p)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#DFBD69] text-[#1B1813] font-bold shadow-2xs border border-[#C5A059]'
                          : 'bg-[#FAF8F3] text-stone-700 hover:bg-[#FAF2DF] border border-[#EAE3D4]'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 text-[#1B1813]" />}
                      <span>{p.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Selected Items List with Stepper */}
              {selectedItems.length > 0 ? (
                <div className="space-y-2 bg-[#FAF9F5] p-3 rounded-2xl border border-[#EDE7DC]">
                  <span className="text-[10px] font-bold text-stone-400 block uppercase tracking-wider">
                    I tuoi articoli scelti:
                  </span>
                  {selectedItems.map((item) => (
                    <div
                      key={item.productId}
                      className="flex items-center justify-between gap-2 p-2 bg-white rounded-xl border border-[#EAE3D4] shadow-2xs"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="text-xs sm:text-sm font-bold text-stone-800 truncate block">
                          {item.productName}
                        </span>
                        {item.isCustom && (
                          <span className="text-[10px] text-[#8C6914] font-medium">Personalizzato</span>
                        )}
                      </div>

                      {/* Stepper */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateItemQuantity(item.productId, -1)}
                          className="w-7 h-7 rounded-lg bg-[#FAF8F3] hover:bg-[#F2ECE0] border border-[#EAE3D4] flex items-center justify-center text-stone-700 cursor-pointer"
                          title="Diminuisci"
                        >
                          <Minus className="w-3 h-3" />
                        </button>

                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) =>
                            setItemQuantityExact(item.productId, parseInt(e.target.value) || 1)
                          }
                          className="w-11 text-center font-mono tabular-nums font-bold text-sm bg-white border border-[#EAE3D4] rounded-md py-1"
                        />

                        <button
                          type="button"
                          onClick={() => updateItemQuantity(item.productId, 1)}
                          className="w-7 h-7 rounded-lg bg-[#FAF8F3] hover:bg-[#F2ECE0] border border-[#EAE3D4] flex items-center justify-center text-stone-700 cursor-pointer"
                          title="Aumenta"
                        >
                          <Plus className="w-3 h-3" />
                        </button>

                        <button
                          type="button"
                          onClick={() => removeItem(item.productId)}
                          className="p-1.5 text-stone-300 hover:text-rose-600 rounded-lg ml-1"
                          title="Rimuovi"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 bg-[#FAF8F2] rounded-xl border border-dashed border-[#DFBD69]/40 text-center text-xs text-[#8C6914] font-medium">
                  Tocca uno o più prodotti sopra per aggiungerli al tuo contributo.
                </div>
              )}

              {/* Custom item button */}
              <div className="mt-2.5">
                {!showCustomInput ? (
                  <button
                    type="button"
                    onClick={() => setShowCustomInput(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8C6914] hover:text-[#5E470E] py-1"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#C5A059]" />
                    <span>+ Aggiungi un altro prodotto non in lista (es. datteri, latte, tè...)</span>
                  </button>
                ) : (
                  <div className="p-3 bg-[#FAF8F2] rounded-xl border border-[#DFBD69]/40 space-y-2 animate-in fade-in duration-150">
                    <span className="text-xs font-bold text-stone-800 block">
                      Aggiungi prodotto personalizzato:
                    </span>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        placeholder="Nome (es. Datteri, Ciambella, Tè alla menta)"
                        className="flex-1 text-xs py-1.5 px-2.5 rounded-lg border border-[#E2DBD0] bg-white"
                      />
                      <input
                        type="number"
                        min="1"
                        value={customQuantity}
                        onChange={(e) => setCustomQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                        placeholder="Qtà"
                        className="w-14 text-xs py-1.5 px-2 text-center rounded-lg border border-[#E2DBD0] bg-white font-mono"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowCustomInput(false)}
                        className="px-2.5 py-1 text-xs text-stone-500 hover:text-stone-800"
                      >
                        Annulla
                      </button>
                      <button
                        type="button"
                        onClick={handleAddCustomProduct}
                        className="px-3 py-1 bg-[#DFBD69] text-[#1B1813] font-bold text-xs rounded-lg hover:bg-[#CFAB4E] shadow-2xs"
                      >
                        Aggiungi alla lista
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* STEP 3: Optional Notes */}
            <div className="pt-2 border-t border-[#F2EDE4]">
              <label className="block text-xs font-bold text-stone-800 mb-1">
                3. Nota per i coordinatori (facoltativa)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Es. Arrivo alle 19:15, porto anche 2 borse termiche"
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2DBD0] focus:border-[#DFBD69] focus:ring-1 focus:ring-[#DFBD69] outline-none"
              />
            </div>
          </div>

          {/* Action Buttons Sticky Footer */}
          <div className="p-4 bg-[#FAF9F5] border-t border-[#EFE9DF] flex flex-col sm:flex-row gap-2 shrink-0">
            {editingPledge && onDeletePledge && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  void onDeletePledge(editingPledge.id);
                }}
                className="py-3 px-4 rounded-xl border border-stone-200 text-stone-600 hover:text-rose-600 hover:bg-rose-50 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
              >
                Annulla Impegno
              </button>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-3 px-5 rounded-xl bg-[#DFBD69] hover:bg-[#CFAB4E] active:scale-[0.98] text-[#1C1814] font-extrabold text-sm sm:text-base shadow-[0_2px_12px_rgba(223,189,105,0.25)] transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-5 h-5 text-[#1C1814]" />
              <span>{isSubmitting ? 'Salvataggio in corso...' : 'Conferma Impegno 🤲'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

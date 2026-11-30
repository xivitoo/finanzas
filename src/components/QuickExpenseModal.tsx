import { useEffect, useRef, useState } from 'react';
import type { VariableExpense } from '../types/budget';
import { getTodayISO, parseAmountToCents } from '../utils/budgetMath';
import { IconClose } from './Icons';

const QUICK_CATEGORIES = ['Comida', 'Transporte', 'Ocio', 'Compras', 'Otros'];

interface QuickExpenseModalProps {
  open: boolean;
  editingExpense: VariableExpense | null;
  onClose: () => void;
  onSave: (expense: VariableExpense) => Promise<void>;
}

export function QuickExpenseModal({
  open,
  editingExpense,
  onClose,
  onSave,
}: QuickExpenseModalProps) {
  const [amountRaw, setAmountRaw] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (editingExpense) {
      setAmountRaw((editingExpense.amountCents / 100).toFixed(2).replace('.', ','));
      setNote(editingExpense.note);
      setCategory(editingExpense.category ?? '');
      setDate(editingExpense.date);
    } else {
      setAmountRaw('');
      setNote('');
      setCategory('');
      setDate(getTodayISO());
    }
    setError(null);
    const timer = setTimeout(() => {
      amountInputRef.current?.focus();
    }, 30);
    return () => clearTimeout(timer);
  }, [open, editingExpense]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseAmountToCents(amountRaw);
    if (amountCents <= 0) {
      setError('Introduce un importe mayor que 0.');
      amountInputRef.current?.focus();
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const expense: VariableExpense = {
        id: editingExpense?.id ?? crypto.randomUUID(),
        amountCents,
        note: note.trim() || category || 'Gasto variable',
        category: category || undefined,
        date: date || getTodayISO(),
        groupId: editingExpense?.groupId,
        groupTitle: editingExpense?.groupTitle,
        groupExpenseId: editingExpense?.groupExpenseId,
        createdAt: editingExpense?.createdAt ?? new Date().toISOString(),
      };
      await onSave(expense);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el gasto.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-neutral-950/40 dark:bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingExpense ? 'Editar gasto' : 'Apuntar gasto rápido'}
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-neutral-50/98 dark:bg-[#0f0f0f]/98 backdrop-blur-md border-t sm:border border-neutral-200 dark:border-neutral-800 shadow-2xl p-6 pb-safe">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-neutral-950 dark:text-neutral-100">
            {editingExpense ? 'Editar gasto' : 'Apuntar gasto'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition active:scale-[0.98]"
            aria-label="Cerrar"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="quick-amount" className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">
              Importe
            </label>
            <div className="relative flex items-center">
              <input
                ref={amountInputRef}
                id="quick-amount"
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value)}
                className="w-full min-h-[64px] rounded-2xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-4 pr-12 text-3xl font-bold font-tabular text-neutral-950 dark:text-white placeholder:text-neutral-300 dark:placeholder:text-neutral-700 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
              />
              <span className="absolute right-4 text-2xl font-semibold font-tabular text-neutral-400">
                €
              </span>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">
              Categoría opcional
            </span>
            <div className="flex flex-wrap gap-2">
              {QUICK_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(active ? '' : cat)}
                    className={`min-h-[44px] px-3.5 rounded-xl text-sm font-medium transition active:scale-[0.98] whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                        : 'bg-white dark:bg-[#171717] text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="quick-note" className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">
                Nota opcional
              </label>
              <input
                id="quick-note"
                type="text"
                placeholder="Café, supermercado..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={100}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-3.5 text-sm text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
              />
            </div>
            <div>
              <label htmlFor="quick-date" className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">
                Fecha
              </label>
              <input
                id="quick-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-3.5 text-sm font-tabular text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
              />
            </div>
          </div>

          {error && (
            <p className="text-sm text-red-600 dark:text-red-400 font-medium">{error}</p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 font-semibold text-sm transition active:scale-[0.98] disabled:opacity-50"
          >
            {saving ? 'Guardando...' : editingExpense ? 'Guardar cambios' : 'Guardar gasto'}
          </button>
        </form>
      </div>
    </div>
  );
}

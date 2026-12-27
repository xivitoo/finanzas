import { useEffect, useRef, useState } from 'react';
import type { VariableExpense } from '../types/budget';
import { getTodayISO, parseAmountToCents } from '../utils/budgetMath';
import { IconAlertTriangle, IconClose } from './Icons';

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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--md-scrim)] backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingExpense ? 'Editar gasto' : 'Apuntar gasto rápido'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container-low)] border-t sm:border border-[var(--md-outline-variant)]/50 shadow-xl p-6 pb-safe">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-[var(--md-on-surface)]">
            {editingExpense ? 'Editar gasto' : 'Apuntar gasto'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition"
            aria-label="Cerrar"
          >
            <IconClose width={20} height={20} className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="quick-amount"
              className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-2"
            >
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
                className="w-full min-h-[64px] rounded-2xl bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/60 px-4 pr-12 text-3xl font-bold font-tabular text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)] focus:border-transparent"
              />
              <span className="absolute right-4 text-2xl font-semibold font-tabular text-[var(--md-outline)]">
                €
              </span>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-2">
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
                    className={`min-h-[44px] px-4 rounded-full text-sm font-medium md-transition active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
                      active
                        ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-semibold'
                        : 'bg-[var(--md-surface)] text-[var(--md-on-surface-variant)] border border-[var(--md-outline-variant)]/45 hover:bg-[var(--md-surface-container-high)]'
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
              <label
                htmlFor="quick-note"
                className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1.5"
              >
                Nota opcional
              </label>
              <input
                id="quick-note"
                type="text"
                placeholder="Café, supermercado..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={100}
                className="w-full min-h-[44px] rounded-2xl bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/60 px-3.5 text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)] focus:border-transparent"
              />
            </div>
            <div>
              <label
                htmlFor="quick-date"
                className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1.5"
              >
                Fecha
              </label>
              <input
                id="quick-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/60 px-3.5 text-sm font-tabular text-[var(--md-on-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)] focus:border-transparent"
              />
            </div>
          </div>

          {error && (
            <p className="inline-flex items-center gap-1.5 text-sm text-[var(--md-error)] font-medium">
              <IconAlertTriangle width={16} height={16} className="w-4 h-4 shrink-0" />
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] hover:opacity-90 font-semibold text-sm md-transition active:scale-[0.98] disabled:opacity-50"
          >
            {saving ? 'Guardando...' : editingExpense ? 'Guardar cambios' : 'Guardar gasto'}
          </button>
        </form>
      </div>
    </div>
  );
}

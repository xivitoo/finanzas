import { useState } from 'react';
import type {
  BudgetConfig,
  FixedExpenseItem,
  IncomeItem,
  SavedGroupLink,
  SubscriptionItem,
} from '../types/budget';
import {
  formatCents,
  formatShortDateES,
  getUpcomingSubscriptions,
  parseAmountToCents,
  type BudgetSummary,
} from '../utils/budgetMath';
import {
  IconAlertTriangle,
  IconBell,
  IconChevronRight,
  IconEdit,
  IconPlus,
  IconTrash,
} from './Icons';

export type SidebarTab = 'resumen' | 'fijos' | 'grupos';

interface SidebarContentProps {
  activeTab: SidebarTab;
  config: BudgetConfig;
  summary: BudgetSummary;
  incomes: IncomeItem[];
  fixedExpenses: FixedExpenseItem[];
  subscriptions: SubscriptionItem[];
  savedGroups: SavedGroupLink[];
  activeGroupId: string | null;
  isIOS: boolean;
  isStandalone: boolean;
  onSaveSavingsGoal: (cents: number) => Promise<void>;
  onSaveIncome: (item: IncomeItem) => Promise<void>;
  onDeleteIncome: (id: string) => Promise<void>;
  onSaveFixedExpense: (item: FixedExpenseItem) => Promise<void>;
  onDeleteFixedExpense: (id: string) => Promise<void>;
  onSaveSubscription: (item: SubscriptionItem) => Promise<void>;
  onDeleteSubscription: (id: string) => Promise<void>;
  onOpenNewGroup: () => void;
  onOpenGroup: (uuid: string) => void;
  onRemoveSavedGroup: (uuid: string) => Promise<void>;
  onOpenIOSGuide: () => void;
}

const inputCls =
  'min-h-[44px] rounded-2xl bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/60 px-3.5 text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)] focus:border-transparent';

export function SidebarContent({
  activeTab,
  config,
  summary,
  incomes,
  fixedExpenses,
  subscriptions,
  savedGroups,
  activeGroupId,
  isIOS,
  isStandalone,
  onSaveSavingsGoal,
  onSaveIncome,
  onDeleteIncome,
  onSaveFixedExpense,
  onDeleteFixedExpense,
  onSaveSubscription,
  onDeleteSubscription,
  onOpenNewGroup,
  onOpenGroup,
  onRemoveSavedGroup,
  onOpenIOSGuide,
}: SidebarContentProps) {
  // Savings goal editor state
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalRaw, setGoalRaw] = useState('');

  // Income form state
  const [showIncomeForm, setShowIncomeForm] = useState(false);
  const [editingIncomeId, setEditingIncomeId] = useState<string | null>(null);
  const [incomeName, setIncomeName] = useState('');
  const [incomeAmountRaw, setIncomeAmountRaw] = useState('');

  // Fixed expense form state
  const [showFixedForm, setShowFixedForm] = useState(false);
  const [editingFixedId, setEditingFixedId] = useState<string | null>(null);
  const [fixedName, setFixedName] = useState('');
  const [fixedAmountRaw, setFixedAmountRaw] = useState('');

  // Subscription form state
  const [showSubForm, setShowSubForm] = useState(false);
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [subName, setSubName] = useState('');
  const [subAmountRaw, setSubAmountRaw] = useState('');
  const [subDay, setSubDay] = useState('1');

  // Join group by link/uuid
  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  const upcomingSubs = getUpcomingSubscriptions(subscriptions);

  const handleGoalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cents = parseAmountToCents(goalRaw);
    await onSaveSavingsGoal(cents);
    setEditingGoal(false);
  };

  const handleIncomeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseAmountToCents(incomeAmountRaw);
    if (!incomeName.trim() || amountCents <= 0) return;
    await onSaveIncome({
      id: editingIncomeId ?? crypto.randomUUID(),
      name: incomeName.trim(),
      amountCents,
    });
    setIncomeName('');
    setIncomeAmountRaw('');
    setEditingIncomeId(null);
    setShowIncomeForm(false);
  };

  const handleFixedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseAmountToCents(fixedAmountRaw);
    if (!fixedName.trim() || amountCents <= 0) return;
    await onSaveFixedExpense({
      id: editingFixedId ?? crypto.randomUUID(),
      name: fixedName.trim(),
      amountCents,
    });
    setFixedName('');
    setFixedAmountRaw('');
    setEditingFixedId(null);
    setShowFixedForm(false);
  };

  const handleSubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseAmountToCents(subAmountRaw);
    const dayNum = Math.min(31, Math.max(1, Number(subDay) || 1));
    if (!subName.trim() || amountCents <= 0) return;
    await onSaveSubscription({
      id: editingSubId ?? crypto.randomUUID(),
      name: subName.trim(),
      amountCents,
      billingDay: dayNum,
    });
    setSubName('');
    setSubAmountRaw('');
    setSubDay('1');
    setEditingSubId(null);
    setShowSubForm(false);
  };

  const handleJoinGroup = (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    const trimmed = joinInput.trim();
    const match = trimmed.match(
      /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i
    );
    if (!match) {
      setJoinError('Enlace o código UUID no válido.');
      return;
    }
    setJoinInput('');
    onOpenGroup(match[0].toLowerCase());
  };

  if (activeTab === 'resumen') {
    return (
      <div className="p-5 space-y-6">
        <div>
          <h2 className="text-sm font-semibold text-[var(--md-on-surface)] mb-3">
            Desglose del mes
          </h2>
          <div className="divide-y divide-[var(--md-outline-variant)]/30">
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm text-[var(--md-on-surface-variant)]">Ingresos base</span>
              <span className="text-sm font-semibold font-tabular text-[var(--md-on-surface)]">
                {formatCents(summary.totalIncomeCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm text-[var(--md-on-surface-variant)]">Gastos fijos</span>
              <span className="text-sm font-medium font-tabular text-[var(--md-on-surface)]">
                -{formatCents(summary.totalFixedCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm text-[var(--md-on-surface-variant)]">Suscripciones</span>
              <span className="text-sm font-medium font-tabular text-[var(--md-on-surface)]">
                -{formatCents(summary.totalSubscriptionsCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm text-[var(--md-on-surface-variant)]">Ahorro objetivo</span>
              <span className="text-sm font-medium font-tabular text-[var(--md-on-surface)]">
                -{formatCents(summary.savingsGoalCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[var(--md-on-surface)]">
                Disponible inicial
              </span>
              <span className="text-sm font-semibold font-tabular text-[var(--md-on-surface)]">
                {formatCents(summary.initialMonthlyAvailableCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm text-[var(--md-on-surface-variant)]">
                Gastado en variables
              </span>
              <span className="text-sm font-medium font-tabular text-[var(--md-on-surface)]">
                -{formatCents(summary.spentThisMonthCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[var(--md-on-surface)]">
                Restante del mes
              </span>
              <span
                className={`text-sm font-bold font-tabular text-right ${
                  summary.isOverBudget
                    ? 'text-[var(--md-error)] inline-flex items-center gap-1'
                    : 'text-[var(--md-secondary)]'
                }`}
              >
                {summary.isOverBudget && (
                  <IconAlertTriangle width={14} height={14} className="w-3.5 h-3.5 shrink-0" />
                )}
                {summary.isOverBudget
                  ? `0,00 € (exceso ${formatCents(summary.excessCents)})`
                  : formatCents(summary.remainingMonthCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm text-[var(--md-on-surface-variant)]">
                Días restantes (con hoy)
              </span>
              <span className="text-sm font-semibold font-tabular text-[var(--md-on-surface)]">
                {summary.daysRemainingIncludingToday} días
              </span>
            </div>
          </div>
        </div>

        {upcomingSubs.length > 0 && (
          <div className="pt-3 border-t border-[var(--md-outline-variant)]/35 space-y-2.5">
            <div className="flex items-center gap-2 text-[var(--md-warning)]">
              <IconBell width={16} height={16} className="w-4 h-4 shrink-0" />
              <h3 className="text-sm font-semibold text-[var(--md-on-surface)]">
                Próximos cargos de suscripciones
              </h3>
            </div>
            <div className="divide-y divide-[var(--md-outline-variant)]/30">
              {upcomingSubs.map(({ subscription, daysUntil }) => (
                <div
                  key={subscription.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--md-on-surface)] truncate">
                      {subscription.name}
                    </p>
                    <p className="text-xs text-[var(--md-on-surface-variant)] font-tabular">
                      {daysUntil === 0
                        ? 'Se cobra hoy'
                        : daysUntil === 1
                          ? 'Se cobra mañana'
                          : `En ${daysUntil} días`}{' '}
                      · Día {subscription.billingDay}
                    </p>
                  </div>
                  <span className="text-sm font-semibold font-tabular text-[var(--md-on-surface)] shrink-0">
                    {formatCents(subscription.amountCents)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {isIOS && !isStandalone && (
          <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 p-4 space-y-2.5">
            <p className="text-xs font-semibold text-[var(--md-on-surface)]">
              Protege tus datos en iOS Safari
            </p>
            <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
              Añade la app a la pantalla de inicio para evitar que Safari borre los datos locales tras 7 días sin actividad.
            </p>
            <button
              type="button"
              onClick={onOpenIOSGuide}
              className="min-h-[44px] w-full rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] hover:opacity-90 text-xs font-semibold md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              Ver cómo añadir a pantalla de inicio
            </button>
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'fijos') {
    return (
      <div className="p-5 space-y-7">
        {/* Ahorro objetivo */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--md-on-surface)]">
              Ahorro objetivo mensual
            </h2>
            {!editingGoal && (
              <button
                type="button"
                onClick={() => {
                  setGoalRaw(
                    config.monthlySavingsGoalCents > 0
                      ? (config.monthlySavingsGoalCents / 100).toFixed(2).replace('.', ',')
                      : ''
                  );
                  setEditingGoal(true);
                }}
                className="min-h-[44px] px-3.5 rounded-full text-xs font-semibold text-[var(--md-secondary)] hover:bg-[var(--md-surface-container-high)] md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
              >
                Editar
              </button>
            )}
          </div>

          {!editingGoal ? (
            <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/40 px-4 py-3.5 flex items-center justify-between">
              <span className="text-xs text-[var(--md-on-surface-variant)]">
                Apartado al mes
              </span>
              <span className="text-lg font-bold font-tabular text-[var(--md-on-surface)]">
                {formatCents(config.monthlySavingsGoalCents)}
              </span>
            </div>
          ) : (
            <form onSubmit={handleGoalSubmit} className="flex items-center gap-2">
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={goalRaw}
                onChange={(e) => setGoalRaw(e.target.value)}
                autoFocus
                className={`flex-1 font-tabular ${inputCls}`}
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] text-xs font-semibold md-transition active:scale-[0.98]"
              >
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setEditingGoal(false)}
                className="min-h-[44px] px-3 rounded-full text-xs font-medium text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
              >
                Cancelar
              </button>
            </form>
          )}
        </section>

        {/* Ingresos */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--md-on-surface)]">
              Ingresos mensuales
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditingIncomeId(null);
                setIncomeName('');
                setIncomeAmountRaw('');
                setShowIncomeForm((v) => !v);
              }}
              className="min-h-[44px] px-3.5 rounded-full flex items-center gap-1.5 text-xs font-semibold text-[var(--md-secondary)] hover:bg-[var(--md-surface-container-high)] md-transition"
            >
              <IconPlus width={16} height={16} className="w-4 h-4" />
              Añadir
            </button>
          </div>

          {showIncomeForm && (
            <form
              onSubmit={handleIncomeSubmit}
              className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/40 p-3.5 space-y-2.5"
            >
              <input
                type="text"
                placeholder="Nombre (ej. Nómina)"
                value={incomeName}
                onChange={(e) => setIncomeName(e.target.value)}
                maxLength={60}
                className={`w-full ${inputCls}`}
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Importe (€)"
                  value={incomeAmountRaw}
                  onChange={(e) => setIncomeAmountRaw(e.target.value)}
                  className={`flex-1 font-tabular ${inputCls}`}
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] text-xs font-semibold"
                >
                  Guardar
                </button>
              </div>
            </form>
          )}

          {incomes.length === 0 ? (
            <p className="text-xs text-[var(--md-on-surface-variant)] py-2">
              Añade tus ingresos base para calcular tu presupuesto diario.
            </p>
          ) : (
            <div className="divide-y divide-[var(--md-outline-variant)]/30">
              {incomes.map((item) => (
                <div
                  key={item.id}
                  className="min-h-[54px] py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--md-on-surface)] truncate">
                      {item.name}
                    </p>
                    <p className="text-xs font-tabular text-[var(--md-on-surface-variant)]">
                      {formatCents(item.amountCents)}
                    </p>
                  </div>
                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingIncomeId(item.id);
                        setIncomeName(item.name);
                        setIncomeAmountRaw((item.amountCents / 100).toFixed(2).replace('.', ','));
                        setShowIncomeForm(true);
                      }}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]"
                      aria-label={`Editar ${item.name}`}
                    >
                      <IconEdit width={16} height={16} className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteIncome(item.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-error)] hover:bg-[var(--md-error-container)]/50"
                      aria-label={`Eliminar ${item.name}`}
                    >
                      <IconTrash width={16} height={16} className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Gastos fijos */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--md-on-surface)]">
              Gastos fijos
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditingFixedId(null);
                setFixedName('');
                setFixedAmountRaw('');
                setShowFixedForm((v) => !v);
              }}
              className="min-h-[44px] px-3.5 rounded-full flex items-center gap-1.5 text-xs font-semibold text-[var(--md-secondary)] hover:bg-[var(--md-surface-container-high)] md-transition"
            >
              <IconPlus width={16} height={16} className="w-4 h-4" />
              Añadir
            </button>
          </div>

          {showFixedForm && (
            <form
              onSubmit={handleFixedSubmit}
              className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/40 p-3.5 space-y-2.5"
            >
              <input
                type="text"
                placeholder="Concepto (ej. Alquiler, Luz)"
                value={fixedName}
                onChange={(e) => setFixedName(e.target.value)}
                maxLength={60}
                className={`w-full ${inputCls}`}
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Importe (€)"
                  value={fixedAmountRaw}
                  onChange={(e) => setFixedAmountRaw(e.target.value)}
                  className={`flex-1 font-tabular ${inputCls}`}
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] text-xs font-semibold"
                >
                  Guardar
                </button>
              </div>
            </form>
          )}

          {fixedExpenses.length === 0 ? (
            <p className="text-xs text-[var(--md-on-surface-variant)] py-2">
              Sin gastos fijos registrados.
            </p>
          ) : (
            <div className="divide-y divide-[var(--md-outline-variant)]/30">
              {fixedExpenses.map((item) => (
                <div
                  key={item.id}
                  className="min-h-[54px] py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--md-on-surface)] truncate">
                      {item.name}
                    </p>
                    <p className="text-xs font-tabular text-[var(--md-on-surface-variant)]">
                      {formatCents(item.amountCents)}
                    </p>
                  </div>
                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFixedId(item.id);
                        setFixedName(item.name);
                        setFixedAmountRaw((item.amountCents / 100).toFixed(2).replace('.', ','));
                        setShowFixedForm(true);
                      }}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]"
                      aria-label={`Editar ${item.name}`}
                    >
                      <IconEdit width={16} height={16} className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFixedExpense(item.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-error)] hover:bg-[var(--md-error-container)]/50"
                      aria-label={`Eliminar ${item.name}`}
                    >
                      <IconTrash width={16} height={16} className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Suscripciones */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--md-on-surface)]">
              Suscripciones
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditingSubId(null);
                setSubName('');
                setSubAmountRaw('');
                setSubDay('1');
                setShowSubForm((v) => !v);
              }}
              className="min-h-[44px] px-3.5 rounded-full flex items-center gap-1.5 text-xs font-semibold text-[var(--md-secondary)] hover:bg-[var(--md-surface-container-high)] md-transition"
            >
              <IconPlus width={16} height={16} className="w-4 h-4" />
              Añadir
            </button>
          </div>

          {showSubForm && (
            <form
              onSubmit={handleSubSubmit}
              className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/40 p-3.5 space-y-2.5"
            >
              <input
                type="text"
                placeholder="Servicio (ej. Gimnasio, Streaming)"
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                maxLength={60}
                className={`w-full ${inputCls}`}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Importe (€)"
                  value={subAmountRaw}
                  onChange={(e) => setSubAmountRaw(e.target.value)}
                  className={`font-tabular ${inputCls}`}
                />
                <input
                  type="number"
                  min={1}
                  max={31}
                  placeholder="Día (1-31)"
                  value={subDay}
                  onChange={(e) => setSubDay(e.target.value)}
                  className={`font-tabular ${inputCls}`}
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] text-xs font-semibold"
              >
                Guardar suscripción
              </button>
            </form>
          )}

          {subscriptions.length === 0 ? (
            <p className="text-xs text-[var(--md-on-surface-variant)] py-2">
              Sin suscripciones registradas.
            </p>
          ) : (
            <div className="divide-y divide-[var(--md-outline-variant)]/30">
              {subscriptions.map((item) => (
                <div
                  key={item.id}
                  className="min-h-[54px] py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--md-on-surface)] truncate">
                      {item.name}
                    </p>
                    <p className="text-xs font-tabular text-[var(--md-on-surface-variant)]">
                      {formatCents(item.amountCents)} · Día {item.billingDay}
                    </p>
                  </div>
                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSubId(item.id);
                        setSubName(item.name);
                        setSubAmountRaw((item.amountCents / 100).toFixed(2).replace('.', ','));
                        setSubDay(String(item.billingDay));
                        setShowSubForm(true);
                      }}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]"
                      aria-label={`Editar ${item.name}`}
                    >
                      <IconEdit width={16} height={16} className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSubscription(item.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-error)] hover:bg-[var(--md-error-container)]/50"
                      aria-label={`Eliminar ${item.name}`}
                    >
                      <IconTrash width={16} height={16} className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // Tab: Grupos
  return (
    <div className="p-5 space-y-6">
      <div className="space-y-3">
        <button
          type="button"
          onClick={onOpenNewGroup}
          className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] hover:opacity-90 text-sm font-semibold md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
        >
          <IconPlus width={16} height={16} className="w-4 h-4" />
          Nuevo grupo de cuentas claras
        </button>

        <form onSubmit={handleJoinGroup} className="space-y-2">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Pegar enlace #/g/... o UUID"
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              className={`flex-1 text-xs ${inputCls}`}
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-full bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/45 text-xs font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] md-transition"
            >
              Abrir
            </button>
          </div>
          {joinError && (
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-error)]">
              <IconAlertTriangle width={14} height={14} className="w-3.5 h-3.5 shrink-0" />
              {joinError}
            </p>
          )}
        </form>
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-[var(--md-on-surface)]">
          Grupos guardados en este dispositivo
        </h2>

        {savedGroups.length === 0 ? (
          <p className="text-xs text-[var(--md-on-surface-variant)] py-3 leading-relaxed">
            Cuando crees o abras un enlace de grupo, aparecerá guardado aquí para volver cuando quieras sin registrarte.
          </p>
        ) : (
          <div className="divide-y divide-[var(--md-outline-variant)]/30">
            {savedGroups.map((group) => {
              const isCurrent = activeGroupId === group.id;
              return (
                <div
                  key={group.id}
                  className="min-h-[60px] py-2 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => onOpenGroup(group.id)}
                    className={`flex-1 min-w-0 min-h-[44px] text-left flex items-center justify-between gap-2 rounded-2xl px-3 -mx-2 md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
                      isCurrent
                        ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                        : 'hover:bg-[var(--md-surface-container-high)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-sm truncate ${
                          isCurrent ? 'font-bold' : 'font-medium text-[var(--md-on-surface)]'
                        }`}
                      >
                        {group.title}
                      </p>
                      <p
                        className={`text-xs font-tabular ${
                          isCurrent
                            ? 'text-[var(--md-on-secondary-container)]/80'
                            : 'text-[var(--md-on-surface-variant)]'
                        }`}
                      >
                        {formatShortDateES(group.lastVisitedAt.slice(0, 10))}
                        {group.participantCount ? ` · ${group.participantCount} pers.` : ''}
                      </p>
                    </div>
                    <IconChevronRight
                      width={16}
                      height={16}
                      className="w-4 h-4 text-[var(--md-outline)] shrink-0"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveSavedGroup(group.id)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-error)] hover:bg-[var(--md-error-container)]/50 shrink-0"
                    aria-label={`Quitar ${group.title} de la lista`}
                  >
                    <IconTrash width={16} height={16} className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

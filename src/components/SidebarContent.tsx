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
import { IconBell, IconChevronRight, IconEdit, IconPlus, IconTrash } from './Icons';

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
          <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 mb-3">
            Desglose del mes
          </h2>
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm text-neutral-600 dark:text-neutral-400">Ingresos base</span>
              <span className="text-sm font-semibold font-tabular text-neutral-950 dark:text-neutral-100">
                {formatCents(summary.totalIncomeCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm text-neutral-600 dark:text-neutral-400">Gastos fijos</span>
              <span className="text-sm font-medium font-tabular text-neutral-700 dark:text-neutral-300">
                -{formatCents(summary.totalFixedCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm text-neutral-600 dark:text-neutral-400">Suscripciones</span>
              <span className="text-sm font-medium font-tabular text-neutral-700 dark:text-neutral-300">
                -{formatCents(summary.totalSubscriptionsCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm text-neutral-600 dark:text-neutral-400">Ahorro objetivo</span>
              <span className="text-sm font-medium font-tabular text-neutral-700 dark:text-neutral-300">
                -{formatCents(summary.savingsGoalCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
                Disponible inicial
              </span>
              <span className="text-sm font-semibold font-tabular text-neutral-950 dark:text-neutral-100">
                {formatCents(summary.initialMonthlyAvailableCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm text-neutral-600 dark:text-neutral-400">
                Gastado en variables
              </span>
              <span className="text-sm font-medium font-tabular text-neutral-700 dark:text-neutral-300">
                -{formatCents(summary.spentThisMonthCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
                Restante del mes
              </span>
              <span
                className={`text-sm font-bold font-tabular ${
                  summary.isOverBudget
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-neutral-950 dark:text-white'
                }`}
              >
                {summary.isOverBudget
                  ? `0,00 € (exceso ${formatCents(summary.excessCents)})`
                  : formatCents(summary.remainingMonthCents)}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-sm text-neutral-600 dark:text-neutral-400">
                Días restantes (con hoy)
              </span>
              <span className="text-sm font-semibold font-tabular text-neutral-950 dark:text-neutral-100">
                {summary.daysRemainingIncludingToday} días
              </span>
            </div>
          </div>
        </div>

        {upcomingSubs.length > 0 && (
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5">
            <div className="flex items-center gap-2">
              <IconBell className="w-4 h-4 text-neutral-600 dark:text-neutral-400 shrink-0" />
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                Próximos cargos de suscripciones
              </h3>
            </div>
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {upcomingSubs.map(({ subscription, daysUntil }) => (
                <div
                  key={subscription.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-neutral-950 dark:text-neutral-100 truncate">
                      {subscription.name}
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 font-tabular">
                      {daysUntil === 0
                        ? 'Se cobra hoy'
                        : daysUntil === 1
                          ? 'Se cobra mañana'
                          : `En ${daysUntil} días`}{' '}
                      · Día {subscription.billingDay}
                    </p>
                  </div>
                  <span className="text-sm font-semibold font-tabular text-neutral-950 dark:text-neutral-100 shrink-0">
                    {formatCents(subscription.amountCents)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {isIOS && !isStandalone && (
          <div className="rounded-2xl bg-neutral-50 dark:bg-[#1c1c1c] border border-neutral-200 dark:border-neutral-800 p-4 space-y-2">
            <p className="text-xs font-semibold text-neutral-950 dark:text-neutral-100">
              Protege tus datos en iOS Safari
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Añade la app a la pantalla de inicio para evitar que Safari borre los datos locales tras 7 días sin actividad.
            </p>
            <button
              type="button"
              onClick={onOpenIOSGuide}
              className="min-h-[44px] w-full rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold transition active:scale-[0.98]"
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
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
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
                className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
              >
                Editar
              </button>
            )}
          </div>

          {!editingGoal ? (
            <div className="rounded-2xl bg-neutral-50 dark:bg-[#0f0f0f] border border-neutral-200 dark:border-neutral-800 px-4 py-3.5 flex items-center justify-between">
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                Apartado al mes
              </span>
              <span className="text-lg font-bold font-tabular text-neutral-950 dark:text-white">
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
                className="flex-1 min-h-[44px] rounded-xl bg-neutral-50 dark:bg-[#0f0f0f] border border-neutral-300 dark:border-neutral-700 px-3 text-sm font-tabular text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold transition active:scale-[0.98]"
              >
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setEditingGoal(false)}
                className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                Cancelar
              </button>
            </form>
          )}
        </section>

        {/* Ingresos */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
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
              className="min-h-[44px] px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
            >
              <IconPlus className="w-4 h-4" />
              Añadir
            </button>
          </div>

          {showIncomeForm && (
            <form
              onSubmit={handleIncomeSubmit}
              className="rounded-2xl bg-neutral-50 dark:bg-[#0f0f0f] border border-neutral-200 dark:border-neutral-800 p-3.5 space-y-2.5"
            >
              <input
                type="text"
                placeholder="Nombre (ej. Nómina)"
                value={incomeName}
                onChange={(e) => setIncomeName(e.target.value)}
                maxLength={60}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-3 text-sm text-neutral-950 dark:text-white"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Importe (€)"
                  value={incomeAmountRaw}
                  onChange={(e) => setIncomeAmountRaw(e.target.value)}
                  className="flex-1 min-h-[44px] rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-3 text-sm font-tabular text-neutral-950 dark:text-white"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold"
                >
                  Guardar
                </button>
              </div>
            </form>
          )}

          {incomes.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2">
              Añade tus ingresos base para calcular tu presupuesto diario.
            </p>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {incomes.map((item) => (
                <div
                  key={item.id}
                  className="min-h-[54px] py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-neutral-950 dark:text-neutral-100 truncate">
                      {item.name}
                    </p>
                    <p className="text-xs font-tabular text-neutral-500 dark:text-neutral-400">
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
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
                      aria-label={`Editar ${item.name}`}
                    >
                      <IconEdit className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteIncome(item.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-red-600 dark:hover:text-red-400"
                      aria-label={`Eliminar ${item.name}`}
                    >
                      <IconTrash className="w-4 h-4" />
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
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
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
              className="min-h-[44px] px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
            >
              <IconPlus className="w-4 h-4" />
              Añadir
            </button>
          </div>

          {showFixedForm && (
            <form
              onSubmit={handleFixedSubmit}
              className="rounded-2xl bg-neutral-50 dark:bg-[#0f0f0f] border border-neutral-200 dark:border-neutral-800 p-3.5 space-y-2.5"
            >
              <input
                type="text"
                placeholder="Concepto (ej. Alquiler, Luz)"
                value={fixedName}
                onChange={(e) => setFixedName(e.target.value)}
                maxLength={60}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-3 text-sm text-neutral-950 dark:text-white"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Importe (€)"
                  value={fixedAmountRaw}
                  onChange={(e) => setFixedAmountRaw(e.target.value)}
                  className="flex-1 min-h-[44px] rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-3 text-sm font-tabular text-neutral-950 dark:text-white"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold"
                >
                  Guardar
                </button>
              </div>
            </form>
          )}

          {fixedExpenses.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2">
              Sin gastos fijos registrados.
            </p>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {fixedExpenses.map((item) => (
                <div
                  key={item.id}
                  className="min-h-[54px] py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-neutral-950 dark:text-neutral-100 truncate">
                      {item.name}
                    </p>
                    <p className="text-xs font-tabular text-neutral-500 dark:text-neutral-400">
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
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
                      aria-label={`Editar ${item.name}`}
                    >
                      <IconEdit className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFixedExpense(item.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-red-600 dark:hover:text-red-400"
                      aria-label={`Eliminar ${item.name}`}
                    >
                      <IconTrash className="w-4 h-4" />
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
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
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
              className="min-h-[44px] px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
            >
              <IconPlus className="w-4 h-4" />
              Añadir
            </button>
          </div>

          {showSubForm && (
            <form
              onSubmit={handleSubSubmit}
              className="rounded-2xl bg-neutral-50 dark:bg-[#0f0f0f] border border-neutral-200 dark:border-neutral-800 p-3.5 space-y-2.5"
            >
              <input
                type="text"
                placeholder="Servicio (ej. Gimnasio, Streaming)"
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                maxLength={60}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-3 text-sm text-neutral-950 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Importe (€)"
                  value={subAmountRaw}
                  onChange={(e) => setSubAmountRaw(e.target.value)}
                  className="min-h-[44px] rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-3 text-sm font-tabular text-neutral-950 dark:text-white"
                />
                <input
                  type="number"
                  min={1}
                  max={31}
                  placeholder="Día (1-31)"
                  value={subDay}
                  onChange={(e) => setSubDay(e.target.value)}
                  className="min-h-[44px] rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-3 text-sm font-tabular text-neutral-950 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold"
              >
                Guardar suscripción
              </button>
            </form>
          )}

          {subscriptions.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2">
              Sin suscripciones registradas.
            </p>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {subscriptions.map((item) => (
                <div
                  key={item.id}
                  className="min-h-[54px] py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-neutral-950 dark:text-neutral-100 truncate">
                      {item.name}
                    </p>
                    <p className="text-xs font-tabular text-neutral-500 dark:text-neutral-400">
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
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
                      aria-label={`Editar ${item.name}`}
                    >
                      <IconEdit className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSubscription(item.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-red-600 dark:hover:text-red-400"
                      aria-label={`Eliminar ${item.name}`}
                    >
                      <IconTrash className="w-4 h-4" />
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
          className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 text-sm font-semibold transition active:scale-[0.98]"
        >
          <IconPlus className="w-4 h-4" />
          Nuevo grupo de cuentas claras
        </button>

        <form onSubmit={handleJoinGroup} className="space-y-2">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Pegar enlace #/g/... o UUID"
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              className="flex-1 min-h-[44px] rounded-xl bg-neutral-50 dark:bg-[#0f0f0f] border border-neutral-200 dark:border-neutral-800 px-3 text-xs text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
            />
            <button
              type="submit"
              className="min-h-[44px] px-3.5 rounded-xl bg-neutral-100 dark:bg-[#1c1c1c] border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-950 dark:text-white hover:bg-neutral-200 dark:hover:bg-neutral-800 transition"
            >
              Abrir
            </button>
          </div>
          {joinError && <p className="text-xs text-red-600 dark:text-red-400">{joinError}</p>}
        </form>
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
          Grupos guardados en este dispositivo
        </h2>

        {savedGroups.length === 0 ? (
          <p className="text-xs text-neutral-500 dark:text-neutral-400 py-3 leading-relaxed">
            Cuando crees o abras un enlace de grupo, aparecerá guardado aquí para volver cuando quieras sin registrarte.
          </p>
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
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
                    className="flex-1 min-w-0 min-h-[44px] text-left flex items-center justify-between gap-2 rounded-xl px-2 -mx-2 hover:bg-neutral-100 dark:hover:bg-neutral-800/60 transition"
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-sm truncate ${
                          isCurrent
                            ? 'font-bold text-neutral-950 dark:text-white'
                            : 'font-medium text-neutral-800 dark:text-neutral-200'
                        }`}
                      >
                        {group.title}
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 font-tabular">
                        {formatShortDateES(group.lastVisitedAt.slice(0, 10))}
                        {group.participantCount ? ` · ${group.participantCount} pers.` : ''}
                      </p>
                    </div>
                    <IconChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveSavedGroup(group.id)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-400 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                    aria-label={`Quitar ${group.title} de la lista`}
                  >
                    <IconTrash className="w-4 h-4" />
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

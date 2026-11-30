import type { SubscriptionItem, VariableExpense } from '../types/budget';
import {
  formatCents,
  formatShortDateES,
  getCurrentMonthKey,
  getTodayISO,
  getUpcomingSubscriptions,
  type BudgetSummary,
} from '../utils/budgetMath';
import { IconBell, IconEdit, IconTrash } from './Icons';

export type HorizonView = 'hoy' | 'semana' | 'mes';

interface PersonalDashboardProps {
  horizon: HorizonView;
  summary: BudgetSummary;
  subscriptions: SubscriptionItem[];
  variableExpenses: VariableExpense[];
  hasConfiguredBudget: boolean;
  onOpenFijosTab: () => void;
  onEditExpense: (expense: VariableExpense) => void;
  onDeleteExpense: (id: string) => Promise<void>;
  onOpenQuickAdd: () => void;
}

export function PersonalDashboard({
  horizon,
  summary,
  subscriptions,
  variableExpenses,
  hasConfiguredBudget,
  onOpenFijosTab,
  onEditExpense,
  onDeleteExpense,
  onOpenQuickAdd,
}: PersonalDashboardProps) {
  const now = new Date();
  const currentMonthKey = getCurrentMonthKey(now);
  const todayISO = getTodayISO(now);
  const dayOfWeek = (now.getDay() + 6) % 7;
  const weekStartDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek);
  const weekStartISO = getTodayISO(weekStartDate);

  const monthExpenses = variableExpenses.filter((e) => e.date.startsWith(currentMonthKey));
  const visibleExpenses =
    horizon === 'hoy'
      ? monthExpenses.filter((e) => e.date === todayISO)
      : horizon === 'semana'
        ? monthExpenses.filter((e) => e.date >= weekStartISO && e.date <= todayISO)
        : monthExpenses;

  const upcomingSubs = getUpcomingSubscriptions(subscriptions, now);

  const monthLabel = now.toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Tarjeta protagonista */}
      <section className="rounded-3xl bg-white/95 dark:bg-[#171717]/95 border border-neutral-200 dark:border-neutral-800 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
          <div>
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 capitalize">
              {monthLabel} · Quedan {summary.daysRemainingIncludingToday}{' '}
              {summary.daysRemainingIncludingToday === 1 ? 'día' : 'días'}
            </p>
            <h1 className="text-lg font-semibold text-neutral-950 dark:text-neutral-100 mt-0.5">
              Disponible para gastar
            </h1>
          </div>
          {!hasConfiguredBudget && (
            <button
              type="button"
              onClick={onOpenFijosTab}
              className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold transition active:scale-[0.98]"
            >
              Configurar ingresos y fijos
            </button>
          )}
        </div>

        {/* 3 cifras clave en tipografía tabular */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-end">
          <div
            className={`sm:col-span-1 transition-opacity duration-150 ${
              horizon === 'hoy' ? 'opacity-100' : 'opacity-75'
            }`}
          >
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
              Hoy
            </p>
            <p
              className={`text-4xl sm:text-5xl font-bold font-tabular tracking-tight ${
                summary.isOverBudget
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-neutral-950 dark:text-white'
              }`}
            >
              {formatCents(summary.todayBudgetCents)}
            </p>
          </div>

          <div
            className={`sm:border-l sm:border-neutral-200 sm:dark:border-neutral-800 sm:pl-6 transition-opacity duration-150 ${
              horizon === 'semana' ? 'opacity-100' : 'opacity-80'
            }`}
          >
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
              Esta semana
            </p>
            <p
              className={`text-2xl sm:text-3xl font-bold font-tabular tracking-tight ${
                summary.isOverBudget
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-neutral-950 dark:text-neutral-100'
              }`}
            >
              {formatCents(summary.weekBudgetCents)}
            </p>
          </div>

          <div
            className={`sm:border-l sm:border-neutral-200 sm:dark:border-neutral-800 sm:pl-6 transition-opacity duration-150 ${
              horizon === 'mes' ? 'opacity-100' : 'opacity-80'
            }`}
          >
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
              Este mes
            </p>
            <p
              className={`text-2xl sm:text-3xl font-bold font-tabular tracking-tight ${
                summary.isOverBudget
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-neutral-950 dark:text-neutral-100'
              }`}
            >
              {formatCents(summary.monthDisplayCents)}
            </p>
          </div>
        </div>

        {summary.isOverBudget && (
          <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-red-600 dark:text-red-400">
              {summary.excessCents > 0
                ? 'Presupuesto mensual superado — ahorro objetivo comprometido'
                : 'Presupuesto disponible agotado (0,00 € restantes)'}
            </span>
            {summary.excessCents > 0 && (
              <span className="text-sm font-bold font-tabular text-red-600 dark:text-red-400">
                Exceso acumulado: {formatCents(summary.excessCents)}
              </span>
            )}
          </div>
        )}
      </section>

      {/* Aviso discreto de suscripciones próximas */}
      {upcomingSubs.length > 0 && (
        <section className="rounded-2xl bg-white/95 dark:bg-[#171717]/95 border border-neutral-200 dark:border-neutral-800 px-5 py-4">
          <div className="flex items-center gap-2 mb-2">
            <IconBell className="w-4 h-4 text-neutral-600 dark:text-neutral-400 shrink-0" />
            <h2 className="text-xs font-semibold text-neutral-950 dark:text-neutral-100">
              Cargos de suscripción próximos
            </h2>
          </div>
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {upcomingSubs.map(({ subscription, daysUntil }) => (
              <div
                key={subscription.id}
                className="py-2 flex items-center justify-between gap-3 text-xs"
              >
                <span className="text-neutral-700 dark:text-neutral-300 truncate">
                  {subscription.name} ·{' '}
                  <span className="text-neutral-500 dark:text-neutral-400">
                    {daysUntil === 0
                      ? 'Cobro hoy'
                      : daysUntil === 1
                        ? 'Cobro mañana'
                        : `En ${daysUntil} días`}
                  </span>
                </span>
                <span className="font-semibold font-tabular text-neutral-950 dark:text-neutral-100 shrink-0">
                  {formatCents(subscription.amountCents)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Historial de movimientos */}
      <section className="rounded-3xl bg-white/95 dark:bg-[#171717]/95 border border-neutral-200 dark:border-neutral-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
              {horizon === 'hoy'
                ? 'Movimientos de hoy'
                : horizon === 'semana'
                  ? 'Movimientos de la semana'
                  : 'Movimientos del mes'}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 font-tabular mt-0.5">
              {visibleExpenses.length}{' '}
              {visibleExpenses.length === 1 ? 'registro' : 'registros'} · Total{' '}
              {formatCents(
                visibleExpenses.reduce((acc, item) => acc + item.amountCents, 0)
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="min-h-[44px] px-4 rounded-xl bg-neutral-100 dark:bg-[#1c1c1c] hover:bg-neutral-200 dark:hover:bg-neutral-800 text-xs font-semibold text-neutral-950 dark:text-white transition active:scale-[0.98]"
          >
            Apuntar gasto
          </button>
        </div>

        {visibleExpenses.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-2">
            <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
              No hay gastos registrados en este periodo
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Pulsa el botón + para apuntar un gasto en menos de 3 segundos.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {visibleExpenses.map((expense) => (
              <div
                key={expense.id}
                className="min-h-[62px] px-6 py-3 flex items-center justify-between gap-3 hover:bg-neutral-50 dark:hover:bg-[#1c1c1c] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-neutral-950 dark:text-neutral-100 truncate">
                    {expense.note}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 font-tabular truncate mt-0.5">
                    <span>{formatShortDateES(expense.date)}</span>
                    {expense.category && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>{expense.category}</span>
                      </>
                    )}
                    {expense.groupTitle && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>Grupo: {expense.groupTitle}</span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-sm font-bold font-tabular text-neutral-950 dark:text-white mr-2">
                    -{formatCents(expense.amountCents)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onEditExpense(expense)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
                    aria-label={`Editar ${expense.note}`}
                  >
                    <IconEdit className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteExpense(expense.id)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
                    aria-label={`Eliminar ${expense.note}`}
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

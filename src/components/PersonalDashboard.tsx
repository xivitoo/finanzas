import { useMemo, useState } from 'react';
import type { SubscriptionItem, VariableExpense } from '../types/budget';
import {
  formatCents,
  formatShortDateES,
  getCurrentMonthKey,
  getTodayISO,
  getUpcomingSubscriptions,
  type BudgetSummary,
} from '../utils/budgetMath';
import { IconBell, IconEdit, IconPlus, IconTrash } from './Icons';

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

const WEEKDAY_LETTERS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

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

  const [selectedDayISO, setSelectedDayISO] = useState<string>(todayISO);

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

  // Datos para el anillo circular según la vista activa (Hoy / Semana / Mes)
  const gaugeData = useMemo(() => {
    if (summary.isOverBudget) {
      return {
        percentLeft: 0,
        label:
          horizon === 'hoy'
            ? 'libre hoy'
            : horizon === 'semana'
              ? 'libre sem.'
              : 'libre mes',
      };
    }

    if (horizon === 'hoy') {
      const startToday = summary.todayBudgetCents + summary.spentTodayCents;
      const pct =
        startToday > 0 ? Math.round((summary.todayBudgetCents / startToday) * 100) : 0;
      return {
        percentLeft: Math.max(0, Math.min(100, pct)),
        label: 'libre hoy',
      };
    }

    if (horizon === 'semana') {
      const startWeek = summary.weekBudgetCents + summary.spentThisWeekCents;
      const pct =
        startWeek > 0 ? Math.round((summary.weekBudgetCents / startWeek) * 100) : 0;
      return {
        percentLeft: Math.max(0, Math.min(100, pct)),
        label: 'libre sem.',
      };
    }

    const initialMonth = Math.max(0, summary.initialMonthlyAvailableCents);
    const pct =
      initialMonth > 0
        ? Math.round((Math.max(0, summary.remainingMonthCents) / initialMonth) * 100)
        : 0;
    return {
      percentLeft: Math.max(0, Math.min(100, pct)),
      label: 'libre mes',
    };
  }, [horizon, summary]);

  // Geometría del anillo SVG
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (gaugeData.percentLeft / 100) * ringCircumference;

  // Datos para la barra apilada "¿A dónde va tu mes?"
  const breakdown = useMemo(() => {
    const fixedAndSubsCents = summary.totalFixedCents + summary.totalSubscriptionsCents;
    const savingsCents = summary.savingsGoalCents;
    const spentVariablesCents = summary.spentThisMonthCents;
    const freeRemainingCents = Math.max(0, summary.remainingMonthCents);

    const totalBase = Math.max(
      summary.totalIncomeCents,
      fixedAndSubsCents + savingsCents + spentVariablesCents + freeRemainingCents
    );

    const safePct = (val: number) =>
      totalBase > 0 ? Math.round((val / totalBase) * 100) : 0;
    const exactWidth = (val: number) =>
      totalBase > 0 ? (val / totalBase) * 100 : 0;

    return {
      totalBase,
      items: [
        {
          id: 'fijos',
          label: 'Fijos y suscripciones',
          cents: fixedAndSubsCents,
          pct: safePct(fixedAndSubsCents),
          widthPct: exactWidth(fixedAndSubsCents),
          swatchClass: 'bg-neutral-900 dark:bg-neutral-100',
        },
        {
          id: 'ahorro',
          label: 'Ahorro objetivo',
          cents: savingsCents,
          pct: safePct(savingsCents),
          widthPct: exactWidth(savingsCents),
          swatchClass: 'bg-neutral-500 dark:bg-neutral-400',
        },
        {
          id: 'gastado',
          label: 'Gastado en variables',
          cents: spentVariablesCents,
          pct: safePct(spentVariablesCents),
          widthPct: exactWidth(spentVariablesCents),
          swatchClass: summary.isOverBudget
            ? 'bg-red-600 dark:bg-red-400'
            : 'bg-neutral-300 dark:bg-neutral-600',
        },
        {
          id: 'disponible',
          label: 'Disponible libre',
          cents: freeRemainingCents,
          pct: safePct(freeRemainingCents),
          widthPct: exactWidth(freeRemainingCents),
          swatchClass:
            'bg-neutral-100 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700',
        },
      ],
    };
  }, [summary]);

  // Datos para el gráfico de los últimos 7 días
  const sevenDayData = useMemo(() => {
    const totalsByDay = new Map<string, number>();
    for (const exp of variableExpenses) {
      totalsByDay.set(exp.date, (totalsByDay.get(exp.date) ?? 0) + exp.amountCents);
    }

    const days: {
      iso: string;
      letter: string;
      dayNum: number;
      cents: number;
      isToday: boolean;
    }[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const iso = getTodayISO(d);
      days.push({
        iso,
        letter: WEEKDAY_LETTERS[d.getDay()],
        dayNum: d.getDate(),
        cents: totalsByDay.get(iso) ?? 0,
        isToday: iso === todayISO,
      });
    }

    const dailyLimitRef =
      summary.todayBudgetCents > 0
        ? summary.todayBudgetCents
        : Math.max(
            0,
            Math.floor(
              Math.max(0, summary.initialMonthlyAvailableCents) /
                Math.max(1, summary.daysInMonth)
            )
          );

    const maxSpent = Math.max(...days.map((d) => d.cents), 0);
    const maxScale = Math.max(maxSpent, dailyLimitRef, 100);

    return {
      days,
      dailyLimitRef,
      maxScale,
      total7DaysCents: days.reduce((acc, d) => acc + d.cents, 0),
    };
  }, [variableExpenses, todayISO, summary]);

  const activeDayEntry =
    sevenDayData.days.find((d) => d.iso === selectedDayISO) ??
    sevenDayData.days[sevenDayData.days.length - 1];

  const showCharts =
    hasConfiguredBudget ||
    summary.spentThisMonthCents > 0 ||
    sevenDayData.total7DaysCents > 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Guía rápida en 3 pasos cuando todavía no hay presupuesto configurado */}
      {!hasConfiguredBudget && (
        <section className="rounded-3xl bg-white/95 dark:bg-[#171717]/95 border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-neutral-950 dark:text-white">
                Configura tu presupuesto en 3 pasos
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Sabrás al instante cuánto puedes gastar hoy sin tocar tu ahorro.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenFijosTab}
              className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold transition active:scale-[0.98]"
            >
              Configurar ahora
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-neutral-50 dark:bg-[#121212] border border-neutral-200/80 dark:border-neutral-800 p-4">
              <span className="text-xs font-bold font-tabular text-neutral-400 dark:text-neutral-500">
                01
              </span>
              <p className="text-sm font-semibold text-neutral-950 dark:text-white mt-1">
                Añade ingresos
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Tu nómina o entradas mensuales habituales.
              </p>
            </div>

            <div className="rounded-2xl bg-neutral-50 dark:bg-[#121212] border border-neutral-200/80 dark:border-neutral-800 p-4">
              <span className="text-xs font-bold font-tabular text-neutral-400 dark:text-neutral-500">
                02
              </span>
              <p className="text-sm font-semibold text-neutral-950 dark:text-white mt-1">
                Fijos y ahorro
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Alquiler, recibos, suscripciones y meta de ahorro.
              </p>
            </div>

            <div className="rounded-2xl bg-neutral-50 dark:bg-[#121212] border border-neutral-200/80 dark:border-neutral-800 p-4">
              <span className="text-xs font-bold font-tabular text-neutral-400 dark:text-neutral-500">
                03
              </span>
              <p className="text-sm font-semibold text-neutral-950 dark:text-white mt-1">
                Gasta tranquilo
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Si hoy gastas menos, tu límite diario sube solo.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Tarjeta protagonista con anillo visual + 3 cifras clave */}
      <section className="rounded-3xl bg-white/95 dark:bg-[#171717]/95 border border-neutral-200 dark:border-neutral-800 p-5 sm:p-7 shadow-sm">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div className="min-w-0">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 capitalize">
              {monthLabel} · Quedan {summary.daysRemainingIncludingToday}{' '}
              {summary.daysRemainingIncludingToday === 1 ? 'día' : 'días'}
            </p>
            <h1 className="text-lg sm:text-xl font-semibold text-neutral-950 dark:text-neutral-100 mt-0.5">
              Disponible para gastar
            </h1>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              {summary.isOverBudget
                ? 'Has superado el límite libre del mes.'
                : 'Se recalcula automáticamente cada vez que apuntas un gasto.'}
            </p>
          </div>

          {/* Anillo visual del margen libre */}
          <div
            className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center"
            aria-label={`${gaugeData.percentLeft}% ${gaugeData.label}`}
          >
            <svg className="w-full h-full -rotate-90" viewBox="0 0 104 104">
              <circle
                cx="52"
                cy="52"
                r={ringRadius}
                fill="none"
                strokeWidth="8"
                className="stroke-neutral-200 dark:stroke-neutral-800"
              />
              <circle
                cx="52"
                cy="52"
                r={ringRadius}
                fill="none"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className={`transition-all duration-500 ${
                  summary.isOverBudget
                    ? 'stroke-red-600 dark:stroke-red-400'
                    : 'stroke-neutral-900 dark:stroke-white'
                }`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
              <span
                className={`text-lg sm:text-xl font-bold font-tabular leading-none ${
                  summary.isOverBudget
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-neutral-950 dark:text-white'
                }`}
              >
                {gaugeData.percentLeft}%
              </span>
              <span className="text-[10px] font-medium text-neutral-500 dark:text-neutral-400 mt-1 leading-none">
                {gaugeData.label}
              </span>
            </div>
          </div>
        </div>

        {/* 3 cifras clave en tipografía tabular */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6 items-end">
          <div
            className={`sm:col-span-1 rounded-2xl p-3.5 sm:p-0 transition-colors ${
              horizon === 'hoy'
                ? 'bg-neutral-50 dark:bg-[#121212] sm:bg-transparent sm:dark:bg-transparent'
                : 'opacity-80'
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
            <p className="text-[11px] font-tabular text-neutral-500 dark:text-neutral-400 mt-1.5">
              Gastado hoy: {formatCents(summary.spentTodayCents)}
            </p>
          </div>

          <div
            className={`rounded-2xl p-3.5 sm:p-0 sm:rounded-none sm:border-l sm:border-neutral-200 sm:dark:border-neutral-800 sm:pl-6 transition-colors ${
              horizon === 'semana'
                ? 'bg-neutral-50 dark:bg-[#121212] sm:bg-transparent sm:dark:bg-transparent'
                : 'opacity-80'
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
            <p className="text-[11px] font-tabular text-neutral-500 dark:text-neutral-400 mt-1.5">
              Gastado semana: {formatCents(summary.spentThisWeekCents)}
            </p>
          </div>

          <div
            className={`rounded-2xl p-3.5 sm:p-0 sm:rounded-none sm:border-l sm:border-neutral-200 sm:dark:border-neutral-800 sm:pl-6 transition-colors ${
              horizon === 'mes'
                ? 'bg-neutral-50 dark:bg-[#121212] sm:bg-transparent sm:dark:bg-transparent'
                : 'opacity-80'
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
            <p className="text-[11px] font-tabular text-neutral-500 dark:text-neutral-400 mt-1.5">
              Gastado mes: {formatCents(summary.spentThisMonthCents)}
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

      {/* Bloque gráfico: Distribución del mes + Ritmo de 7 días */}
      {showCharts && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
          {/* Gráfico 1: ¿A dónde va tu mes? */}
          <section className="rounded-3xl bg-white/95 dark:bg-[#171717]/95 border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                  ¿A dónde va tu mes?
                </h2>
                <span className="text-xs font-semibold font-tabular text-neutral-500 dark:text-neutral-400">
                  Ingresos {formatCents(summary.totalIncomeCents)}
                </span>
              </div>

              {/* Barra horizontal apilada */}
              <div
                className="mt-4 h-4 w-full rounded-xl overflow-hidden flex bg-neutral-100 dark:bg-neutral-800 p-0.5 gap-0.5"
                role="img"
                aria-label="Distribución visual del presupuesto mensual"
              >
                {breakdown.items.map((item) =>
                  item.widthPct > 0 ? (
                    <div
                      key={item.id}
                      style={{ width: `${Math.max(item.widthPct, 2)}%` }}
                      className={`h-full rounded-md transition-all duration-300 ${item.swatchClass}`}
                      title={`${item.label}: ${formatCents(item.cents)} (${item.pct}%)`}
                    />
                  ) : null
                )}
              </div>
            </div>

            <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {breakdown.items.map((item) => (
                <div
                  key={item.id}
                  className="py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-[3px] shrink-0 ${item.swatchClass}`}
                      aria-hidden="true"
                    />
                    <span className="text-neutral-700 dark:text-neutral-300 truncate">
                      {item.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 font-tabular">
                    <span className="text-neutral-400 dark:text-neutral-500 w-9 text-right">
                      {item.pct}%
                    </span>
                    <span className="font-semibold text-neutral-950 dark:text-neutral-100 min-w-[72px] text-right">
                      {formatCents(item.cents)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Gráfico 2: Ritmo de los últimos 7 días */}
          <section className="rounded-3xl bg-white/95 dark:bg-[#171717]/95 border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                  Últimos 7 días
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Toca una barra para ver el detalle
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  {activeDayEntry.isToday ? 'Hoy' : formatShortDateES(activeDayEntry.iso)}
                </p>
                <p className="text-sm font-bold font-tabular text-neutral-950 dark:text-white">
                  {formatCents(activeDayEntry.cents)}
                </p>
              </div>
            </div>

            <div className="relative pt-3">
              {/* Línea de referencia del límite diario */}
              {sevenDayData.dailyLimitRef > 0 && (
                <div
                  className="absolute inset-x-0 border-t border-dashed border-neutral-300 dark:border-neutral-700 pointer-events-none"
                  style={{
                    bottom: `${
                      30 +
                      Math.min(
                        92,
                        (sevenDayData.dailyLimitRef / sevenDayData.maxScale) * 92
                      )
                    }px`,
                  }}
                />
              )}

              <div className="grid grid-cols-7 gap-1.5 items-end">
                {sevenDayData.days.map((day) => {
                  const heightPx =
                    day.cents === 0
                      ? 4
                      : Math.max(8, Math.round((day.cents / sevenDayData.maxScale) * 92));
                  const isSelected = day.iso === activeDayEntry.iso;
                  const exceededRef =
                    sevenDayData.dailyLimitRef > 0 &&
                    day.cents > sevenDayData.dailyLimitRef;

                  return (
                    <button
                      key={day.iso}
                      type="button"
                      onClick={() => setSelectedDayISO(day.iso)}
                      className="flex flex-col items-center gap-1.5 min-h-[44px] justify-end group focus:outline-none"
                      aria-label={`${formatShortDateES(day.iso)}: ${formatCents(day.cents)}`}
                    >
                      <div className="h-[96px] w-full flex items-end justify-center">
                        <div
                          style={{ height: `${heightPx}px` }}
                          className={`w-full max-w-[26px] rounded-t-lg transition-all duration-300 ${
                            day.cents === 0
                              ? 'bg-neutral-200 dark:bg-neutral-800'
                              : exceededRef && summary.isOverBudget
                                ? 'bg-red-600 dark:bg-red-400'
                                : isSelected || day.isToday
                                  ? 'bg-neutral-900 dark:bg-white'
                                  : 'bg-neutral-400 dark:bg-neutral-600 group-hover:bg-neutral-700 dark:group-hover:bg-neutral-300'
                          }`}
                        />
                      </div>
                      <span
                        className={`text-[11px] font-tabular leading-none pb-0.5 ${
                          isSelected
                            ? 'font-bold text-neutral-950 dark:text-white border-b-2 border-neutral-950 dark:border-white'
                            : day.isToday
                              ? 'font-semibold text-neutral-700 dark:text-neutral-300'
                              : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {day.letter}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 font-tabular pt-1 border-t border-neutral-100 dark:border-neutral-800">
              <span>Total 7 días: {formatCents(sevenDayData.total7DaysCents)}</span>
              {sevenDayData.dailyLimitRef > 0 && (
                <span>Ref. diaria: {formatCents(sevenDayData.dailyLimitRef)}</span>
              )}
            </div>
          </section>
        </div>
      )}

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
        <div className="px-5 sm:px-6 py-4 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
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
            className="min-h-[44px] px-4 rounded-xl bg-neutral-100 dark:bg-[#1c1c1c] hover:bg-neutral-200 dark:hover:bg-neutral-800 text-xs font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5 transition active:scale-[0.98]"
          >
            <IconPlus className="w-4 h-4" />
            <span>Apuntar</span>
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
                className="min-h-[62px] px-5 sm:px-6 py-3 flex items-center justify-between gap-3 hover:bg-neutral-50 dark:hover:bg-[#1c1c1c] transition-colors"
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
                  <span className="text-sm font-bold font-tabular text-neutral-950 dark:text-white mr-1 sm:mr-2">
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

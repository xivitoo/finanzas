import type {
  BudgetConfig,
  FixedExpenseItem,
  IncomeItem,
  SettlementTransfer,
  SharedGroupExpense,
  SubscriptionItem,
  VariableExpense,
} from '../types/budget';

export function formatCents(cents: number, showSign = false): string {
  const isNegative = cents < 0;
  const absCents = Math.abs(Math.round(cents));
  const euros = (absCents / 100).toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (isNegative) return `-${euros} €`;
  if (showSign && absCents > 0) return `+${euros} €`;
  return `${euros} €`;
}

export function parseAmountToCents(raw: string): number {
  const normalized = raw.replace(/\s/g, '').replace(',', '.');
  if (!normalized) return 0;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100);
}

export function getTodayISO(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatShortDateES(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
  });
}

export interface BudgetSummary {
  totalIncomeCents: number;
  totalFixedCents: number;
  totalSubscriptionsCents: number;
  savingsGoalCents: number;
  initialMonthlyAvailableCents: number;
  spentThisMonthCents: number;
  spentTodayCents: number;
  spentThisWeekCents: number;
  remainingMonthCents: number;
  todayBudgetCents: number;
  weekBudgetCents: number;
  monthDisplayCents: number;
  daysRemainingIncludingToday: number;
  daysInMonth: number;
  isOverBudget: boolean;
  excessCents: number;
}

export function calculateBudgetSummary(
  config: BudgetConfig,
  incomes: IncomeItem[],
  fixedExpenses: FixedExpenseItem[],
  subscriptions: SubscriptionItem[],
  variableExpenses: VariableExpense[],
  now = new Date()
): BudgetSummary {
  const totalIncomeCents = incomes.reduce((acc, item) => acc + item.amountCents, 0);
  const totalFixedCents = fixedExpenses.reduce((acc, item) => acc + item.amountCents, 0);
  const totalSubscriptionsCents = subscriptions.reduce((acc, item) => acc + item.amountCents, 0);
  const savingsGoalCents = config.monthlySavingsGoalCents;

  const initialMonthlyAvailableCents =
    totalIncomeCents - totalFixedCents - totalSubscriptionsCents - savingsGoalCents;

  const currentMonthKey = getCurrentMonthKey(now);
  const todayISO = getTodayISO(now);

  // Start of current week (Monday-based)
  const dayOfWeek = (now.getDay() + 6) % 7; // 0 = Monday .. 6 = Sunday
  const weekStartDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek);
  const weekStartISO = getTodayISO(weekStartDate);

  const monthExpenses = variableExpenses.filter((e) => e.date.startsWith(currentMonthKey));
  const spentThisMonthCents = monthExpenses.reduce((acc, item) => acc + item.amountCents, 0);
  const spentTodayCents = monthExpenses
    .filter((e) => e.date === todayISO)
    .reduce((acc, item) => acc + item.amountCents, 0);
  const spentThisWeekCents = monthExpenses
    .filter((e) => e.date >= weekStartISO && e.date <= todayISO)
    .reduce((acc, item) => acc + item.amountCents, 0);

  const remainingMonthCents = initialMonthlyAvailableCents - spentThisMonthCents;

  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayDay = now.getDate();
  const daysRemainingIncludingToday = Math.max(1, daysInMonth - todayDay + 1);

  const isOverBudget = remainingMonthCents <= 0;
  const excessCents = remainingMonthCents < 0 ? Math.abs(remainingMonthCents) : 0;

  if (isOverBudget) {
    return {
      totalIncomeCents,
      totalFixedCents,
      totalSubscriptionsCents,
      savingsGoalCents,
      initialMonthlyAvailableCents,
      spentThisMonthCents,
      spentTodayCents,
      spentThisWeekCents,
      remainingMonthCents,
      todayBudgetCents: 0,
      weekBudgetCents: 0,
      monthDisplayCents: 0,
      daysRemainingIncludingToday,
      daysInMonth,
      isOverBudget: true,
      excessCents,
    };
  }

  const todayBudgetCents = Math.floor(remainingMonthCents / daysRemainingIncludingToday);
  const weekHorizon = Math.min(7, daysRemainingIncludingToday);
  const weekBudgetCents = todayBudgetCents * weekHorizon;

  return {
    totalIncomeCents,
    totalFixedCents,
    totalSubscriptionsCents,
    savingsGoalCents,
    initialMonthlyAvailableCents,
    spentThisMonthCents,
    spentTodayCents,
    spentThisWeekCents,
    remainingMonthCents,
    todayBudgetCents,
    weekBudgetCents,
    monthDisplayCents: remainingMonthCents,
    daysRemainingIncludingToday,
    daysInMonth,
    isOverBudget: false,
    excessCents: 0,
  };
}

export interface UpcomingSubscription {
  subscription: SubscriptionItem;
  daysUntil: number;
}

export function getUpcomingSubscriptions(
  subscriptions: SubscriptionItem[],
  now = new Date()
): UpcomingSubscription[] {
  const year = now.getFullYear();
  const month = now.getMonth();
  const todayDay = now.getDate();
  const daysInThisMonth = new Date(year, month + 1, 0).getDate();
  const daysInNextMonth = new Date(year, month + 2, 0).getDate();

  const results: UpcomingSubscription[] = [];

  for (const sub of subscriptions) {
    const clampedThisMonth = Math.min(sub.billingDay, daysInThisMonth);
    let diff = clampedThisMonth - todayDay;
    if (diff < 0) {
      const clampedNextMonth = Math.min(sub.billingDay, daysInNextMonth);
      diff = daysInThisMonth - todayDay + clampedNextMonth;
    }
    if (diff >= 0 && diff <= 3) {
      results.push({ subscription: sub, daysUntil: diff });
    }
  }

  return results.sort((a, b) => a.daysUntil - b.daysUntil);
}

export function calculateParticipantShareCents(
  expense: SharedGroupExpense,
  participantName: string
): number {
  if (!expense.splitBetween.includes(participantName)) return 0;

  if (expense.customShares && Object.keys(expense.customShares).length > 0) {
    return expense.customShares[participantName] ?? 0;
  }

  const count = expense.splitBetween.length;
  if (count === 0) return 0;
  const baseShare = Math.floor(expense.amountCents / count);
  const remainder = expense.amountCents % count;
  const idx = expense.splitBetween.indexOf(participantName);
  return baseShare + (idx < remainder ? 1 : 0);
}

export function calculateGroupBalances(
  participants: string[],
  expenses: SharedGroupExpense[]
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const p of participants) {
    balances[p] = 0;
  }

  for (const exp of expenses) {
    if (!(exp.paidBy in balances)) {
      balances[exp.paidBy] = 0;
    }
    balances[exp.paidBy] += exp.amountCents;

    if (exp.customShares && Object.keys(exp.customShares).length > 0) {
      for (const p of exp.splitBetween) {
        if (!(p in balances)) balances[p] = 0;
        balances[p] -= exp.customShares[p] ?? 0;
      }
    } else if (exp.splitBetween.length > 0) {
      const count = exp.splitBetween.length;
      const baseShare = Math.floor(exp.amountCents / count);
      const remainder = exp.amountCents % count;
      exp.splitBetween.forEach((p, idx) => {
        if (!(p in balances)) balances[p] = 0;
        balances[p] -= baseShare + (idx < remainder ? 1 : 0);
      });
    }
  }

  return balances;
}

export function calculateGroupSettlements(
  participants: string[],
  expenses: SharedGroupExpense[]
): SettlementTransfer[] {
  const balances = calculateGroupBalances(participants, expenses);

  const creditors: { name: string; amount: number }[] = [];
  const debtors: { name: string; amount: number }[] = [];

  for (const [name, balance] of Object.entries(balances)) {
    if (balance > 0) {
      creditors.push({ name, amount: balance });
    } else if (balance < 0) {
      debtors.push({ name, amount: Math.abs(balance) });
    }
  }

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const transfers: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settledAmount = Math.min(debtor.amount, creditor.amount);

    if (settledAmount > 0) {
      transfers.push({
        from: debtor.name,
        to: creditor.name,
        amountCents: settledAmount,
      });
    }

    debtor.amount -= settledAmount;
    creditor.amount -= settledAmount;

    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }

  return transfers;
}

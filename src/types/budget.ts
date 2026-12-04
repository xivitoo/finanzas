export interface IncomeItem {
  id: string;
  name: string;
  amountCents: number;
}

export interface FixedExpenseItem {
  id: string;
  name: string;
  amountCents: number;
}

export interface SubscriptionItem {
  id: string;
  name: string;
  amountCents: number;
  billingDay: number; // 1..31
}

export interface VariableExpense {
  id: string;
  amountCents: number;
  note: string;
  category?: string;
  date: string; // YYYY-MM-DD
  groupId?: string;
  groupTitle?: string;
  groupExpenseId?: string;
  createdAt: string; // ISO
}

export interface SavedGroupLink {
  id: string; // UUID v4
  title: string;
  lastVisitedAt: string; // ISO
  participantCount?: number;
}

export interface BudgetConfig {
  id: 'default';
  monthlySavingsGoalCents: number;
  updatedAt: string;
}

export type CommissionType = 'fixed' | 'percent';
export type InvestmentInputMode = 'amount' | 'shares';

export interface StockInvestment {
  symbol: string;
  label?: string;
  invested: boolean;
  inputMode: InvestmentInputMode;
  investedAmountEur: number;
  shares: number;
  entryPrice: number;
  quoteCurrency: string;
  commissionType: CommissionType;
  buyCommissionValue: number;
  sellCommissionValue: number;
  includeSellCommission: boolean;
  updatedAt: string;
}

export interface LocalBackupPayload {
  version: 1;
  exportedAt: string;
  config: BudgetConfig;
  incomes: IncomeItem[];
  fixedExpenses: FixedExpenseItem[];
  subscriptions: SubscriptionItem[];
  variableExpenses: VariableExpense[];
  savedGroups: SavedGroupLink[];
  investments?: StockInvestment[];
}

export interface SharedGroup {
  id: string;
  title: string;
  participants: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SharedGroupExpense {
  id: string;
  description: string;
  amountCents: number;
  paidBy: string;
  splitBetween: string[];
  customShares?: Record<string, number>;
  isSettlement: boolean;
  date: string; // YYYY-MM-DD
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SettlementTransfer {
  from: string;
  to: string;
  amountCents: number;
}

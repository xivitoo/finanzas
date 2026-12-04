import type {
  BudgetConfig,
  FixedExpenseItem,
  IncomeItem,
  LocalBackupPayload,
  SavedGroupLink,
  StockInvestment,
  SubscriptionItem,
  VariableExpense,
} from '../types/budget';

const DB_NAME = 'xiviot_budget_db';
const DB_VERSION = 2;

const STORES = {
  CONFIG: 'config',
  INCOMES: 'incomes',
  FIXED_EXPENSES: 'fixedExpenses',
  SUBSCRIPTIONS: 'subscriptions',
  VARIABLE_EXPENSES: 'variableExpenses',
  SAVED_GROUPS: 'savedGroups',
  INVESTMENTS: 'investments',
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

const DEFAULT_CONFIG: BudgetConfig = {
  id: 'default',
  monthlySavingsGoalCents: 0,
  updatedAt: new Date().toISOString(),
};

let dbPromise: Promise<IDBDatabase> | null = null;
const changeListeners = new Set<() => void>();

function notifyChange() {
  changeListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener error
    }
  });
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.CONFIG)) {
        db.createObjectStore(STORES.CONFIG, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.INCOMES)) {
        db.createObjectStore(STORES.INCOMES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.FIXED_EXPENSES)) {
        db.createObjectStore(STORES.FIXED_EXPENSES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.SUBSCRIPTIONS)) {
        db.createObjectStore(STORES.SUBSCRIPTIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.VARIABLE_EXPENSES)) {
        const store = db.createObjectStore(STORES.VARIABLE_EXPENSES, { keyPath: 'id' });
        store.createIndex('by_date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.SAVED_GROUPS)) {
        db.createObjectStore(STORES.SAVED_GROUPS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.INVESTMENTS)) {
        db.createObjectStore(STORES.INVESTMENTS, { keyPath: 'symbol' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  return dbPromise;
}

async function getAllFromStore<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: StoreName, item: T, emit = true): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  if (emit) notifyChange();
}

async function deleteFromStore(storeName: StoreName, id: string, emit = true): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  if (emit) notifyChange();
}

export const storageDbService = {
  subscribeChanges(listener: () => void): () => void {
    changeListeners.add(listener);
    return () => changeListeners.delete(listener);
  },

  async getConfig(): Promise<BudgetConfig> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES.CONFIG, 'readonly');
      const req = tx.objectStore(STORES.CONFIG).get('default');
      req.onsuccess = () => resolve((req.result as BudgetConfig) ?? DEFAULT_CONFIG);
      req.onerror = () => reject(req.error);
    });
  },

  async saveConfig(monthlySavingsGoalCents: number): Promise<BudgetConfig> {
    const config: BudgetConfig = {
      id: 'default',
      monthlySavingsGoalCents: Math.max(0, Math.round(monthlySavingsGoalCents)),
      updatedAt: new Date().toISOString(),
    };
    await putInStore(STORES.CONFIG, config);
    return config;
  },

  async getIncomes(): Promise<IncomeItem[]> {
    return getAllFromStore<IncomeItem>(STORES.INCOMES);
  },

  async saveIncome(item: IncomeItem): Promise<void> {
    await putInStore(STORES.INCOMES, item);
  },

  async deleteIncome(id: string): Promise<void> {
    await deleteFromStore(STORES.INCOMES, id);
  },

  async getFixedExpenses(): Promise<FixedExpenseItem[]> {
    return getAllFromStore<FixedExpenseItem>(STORES.FIXED_EXPENSES);
  },

  async saveFixedExpense(item: FixedExpenseItem): Promise<void> {
    await putInStore(STORES.FIXED_EXPENSES, item);
  },

  async deleteFixedExpense(id: string): Promise<void> {
    await deleteFromStore(STORES.FIXED_EXPENSES, id);
  },

  async getSubscriptions(): Promise<SubscriptionItem[]> {
    return getAllFromStore<SubscriptionItem>(STORES.SUBSCRIPTIONS);
  },

  async saveSubscription(item: SubscriptionItem): Promise<void> {
    await putInStore(STORES.SUBSCRIPTIONS, item);
  },

  async deleteSubscription(id: string): Promise<void> {
    await deleteFromStore(STORES.SUBSCRIPTIONS, id);
  },

  async getVariableExpenses(): Promise<VariableExpense[]> {
    const list = await getAllFromStore<VariableExpense>(STORES.VARIABLE_EXPENSES);
    return list.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
  },

  async saveVariableExpense(item: VariableExpense): Promise<void> {
    await putInStore(STORES.VARIABLE_EXPENSES, item);
  },

  async deleteVariableExpense(id: string): Promise<void> {
    await deleteFromStore(STORES.VARIABLE_EXPENSES, id);
  },

  async getSavedGroups(): Promise<SavedGroupLink[]> {
    const list = await getAllFromStore<SavedGroupLink>(STORES.SAVED_GROUPS);
    return list.sort((a, b) => b.lastVisitedAt.localeCompare(a.lastVisitedAt));
  },

  async upsertSavedGroup(group: SavedGroupLink): Promise<void> {
    await putInStore(STORES.SAVED_GROUPS, group);
  },

  async deleteSavedGroup(id: string): Promise<void> {
    await deleteFromStore(STORES.SAVED_GROUPS, id);
  },

  async getInvestments(): Promise<StockInvestment[]> {
    const list = await getAllFromStore<StockInvestment>(STORES.INVESTMENTS);
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async saveInvestment(item: StockInvestment): Promise<void> {
    await putInStore(STORES.INVESTMENTS, item);
  },

  async deleteInvestment(symbol: string): Promise<void> {
    await deleteFromStore(STORES.INVESTMENTS, symbol);
  },

  async exportAllData(): Promise<LocalBackupPayload> {
    const [
      config,
      incomes,
      fixedExpenses,
      subscriptions,
      variableExpenses,
      savedGroups,
      investments,
    ] = await Promise.all([
      this.getConfig(),
      this.getIncomes(),
      this.getFixedExpenses(),
      this.getSubscriptions(),
      this.getVariableExpenses(),
      this.getSavedGroups(),
      this.getInvestments(),
    ]);

    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      config,
      incomes,
      fixedExpenses,
      subscriptions,
      variableExpenses,
      savedGroups,
      investments,
    };
  },

  async restoreAllData(payload: LocalBackupPayload): Promise<void> {
    const db = await openDb();
    const storeNames = Object.values(STORES);

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      for (const name of storeNames) {
        tx.objectStore(name).clear();
      }
      tx.objectStore(STORES.CONFIG).put(payload.config ?? DEFAULT_CONFIG);
      for (const item of payload.incomes ?? []) {
        tx.objectStore(STORES.INCOMES).put(item);
      }
      for (const item of payload.fixedExpenses ?? []) {
        tx.objectStore(STORES.FIXED_EXPENSES).put(item);
      }
      for (const item of payload.subscriptions ?? []) {
        tx.objectStore(STORES.SUBSCRIPTIONS).put(item);
      }
      for (const item of payload.variableExpenses ?? []) {
        tx.objectStore(STORES.VARIABLE_EXPENSES).put(item);
      }
      for (const item of payload.savedGroups ?? []) {
        tx.objectStore(STORES.SAVED_GROUPS).put(item);
      }
      for (const item of payload.investments ?? []) {
        tx.objectStore(STORES.INVESTMENTS).put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};

export function getLocalIdentityForGroup(groupId: string): string | null {
  try {
    return localStorage.getItem(`xiviot_group_identity_${groupId}`);
  } catch {
    return null;
  }
}

export function setLocalIdentityForGroup(groupId: string, participantName: string): void {
  try {
    localStorage.setItem(`xiviot_group_identity_${groupId}`, participantName);
  } catch {
    // ignore storage errors
  }
}

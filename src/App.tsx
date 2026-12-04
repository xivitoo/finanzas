import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackToSuiteLink } from './components/BackToSuiteLink';
import { ContextSwitcherModal } from './components/ContextSwitcherModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GroupRoomStage, type GroupSubTab } from './components/GroupRoomStage';
import {
  IconArchive,
  IconCoffee,
  IconDownload,
  IconMoon,
  IconPlus,
  IconRepeat,
  IconSun,
  IconUsers,
  IconWallet,
  IconChevronDown,
} from './components/Icons';
import { IOSInstallModal } from './components/IOSInstallModal';
import { KOFI_DONATION_URL, KofiDonationToast } from './components/KofiDonationToast';
import { MobileBottomSheet, type SheetSnap } from './components/MobileBottomSheet';
import { NewGroupModal } from './components/NewGroupModal';
import { PersonalDashboard, type HorizonView } from './components/PersonalDashboard';
import { QuickExpenseModal } from './components/QuickExpenseModal';
import { SettingsBackupModal } from './components/SettingsBackupModal';
import { SidebarContent, type SidebarTab } from './components/SidebarContent';
import { StockMarketStage } from './components/StockMarketStage';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useTheme } from './hooks/useTheme';
import { isValidUuidV4, testFirestoreConnection } from './services/firebaseService';
import { storageDbService } from './services/storageDbService';
import type {
  BudgetConfig,
  FixedExpenseItem,
  IncomeItem,
  LocalBackupPayload,
  SavedGroupLink,
  SharedGroup,
  StockInvestment,
  SubscriptionItem,
  VariableExpense,
} from './types/budget';
import { calculateBudgetSummary, formatCents } from './utils/budgetMath';

function parseGroupIdFromHash(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash;
  const match = hash.match(/^#\/g\/([0-9a-f-]{36})$/i);
  if (!match) return null;
  return isValidUuidV4(match[1]) ? match[1].toLowerCase() : null;
}

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const { isInstallable, isStandalone, isIOS, isOnline, install } = usePWAInstall();

  // Route state (#/g/[uuid] or null for Personal Budget)
  const [activeGroupId, setActiveGroupId] = useState<string | null>(() => parseGroupIdFromHash());

  // Navigation & UI tabs
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('resumen');
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>('min');
  const [horizon, setHorizon] = useState<HorizonView>('hoy');
  const [showBolsa, setShowBolsa] = useState(false);
  const [groupSubTab, setGroupSubTab] = useState<GroupSubTab>('gastos');

  // Local IndexedDB state
  const [dbLoaded, setDbLoaded] = useState(false);
  const [config, setConfig] = useState<BudgetConfig>({
    id: 'default',
    monthlySavingsGoalCents: 0,
    updatedAt: new Date().toISOString(),
  });
  const [incomes, setIncomes] = useState<IncomeItem[]>([]);
  const [fixedExpenses, setFixedExpenses] = useState<FixedExpenseItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [variableExpenses, setVariableExpenses] = useState<VariableExpense[]>([]);
  const [savedGroups, setSavedGroups] = useState<SavedGroupLink[]>([]);
  const [investments, setInvestments] = useState<StockInvestment[]>([]);

  // Modals
  const [quickExpenseOpen, setQuickExpenseOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<VariableExpense | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  // Local backup timestamp state
  const [lastBackupTime, setLastBackupTime] = useState<string | null>(() => {
    try {
      return localStorage.getItem('xiviot_last_local_backup');
    } catch {
      return null;
    }
  });

  const loadLocalData = useCallback(async () => {
    const [cfg, inc, fix, sub, vars, grps, invs] = await Promise.all([
      storageDbService.getConfig(),
      storageDbService.getIncomes(),
      storageDbService.getFixedExpenses(),
      storageDbService.getSubscriptions(),
      storageDbService.getVariableExpenses(),
      storageDbService.getSavedGroups(),
      storageDbService.getInvestments(),
    ]);
    setConfig(cfg);
    setIncomes(inc);
    setFixedExpenses(fix);
    setSubscriptions(sub);
    setVariableExpenses(vars);
    setSavedGroups(grps);
    setInvestments(invs);
    setDbLoaded(true);
  }, []);

  // Boot: load IndexedDB + test Firestore connection + listen to hash changes
  useEffect(() => {
    loadLocalData();
    testFirestoreConnection();

    const handleHashChange = () => {
      const gid = parseGroupIdFromHash();
      setActiveGroupId(gid);
      if (gid) setShowBolsa(false);
    };
    window.addEventListener('hashchange', handleHashChange);

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [loadLocalData]);

  // Derived budget math
  const summary = useMemo(
    () =>
      calculateBudgetSummary(
        config,
        incomes,
        fixedExpenses,
        subscriptions,
        variableExpenses
      ),
    [config, incomes, fixedExpenses, subscriptions, variableExpenses]
  );

  const deductedGroupExpenseIds = useMemo(() => {
    const set = new Set<string>();
    for (const v of variableExpenses) {
      if (v.groupExpenseId) set.add(v.groupExpenseId);
    }
    return set;
  }, [variableExpenses]);

  const activeGroupTitle = useMemo(() => {
    if (!activeGroupId) return null;
    const found = savedGroups.find((g) => g.id === activeGroupId);
    return found?.title ?? 'Grupo compartido';
  }, [activeGroupId, savedGroups]);

  const activeWorkspaceView: 'personal' | 'bolsa' | 'group' =
    activeGroupId !== null ? 'group' : showBolsa ? 'bolsa' : 'personal';

  useEffect(() => {
    document.title =
      activeWorkspaceView === 'group'
        ? `${activeGroupTitle} · Finanzas by XivIoT`
        : activeWorkspaceView === 'bolsa'
          ? 'Bolsa en tiempo real · Finanzas by XivIoT'
          : 'Finanzas by XivIoT – Presupuesto y Gastos en Grupo';
  }, [activeWorkspaceView, activeGroupTitle]);

  // Navigation handlers
  const navigateToPersonal = () => {
    if (window.location.hash) {
      window.location.hash = '';
    }
    setActiveGroupId(null);
    setShowBolsa(false);
  };

  const navigateToBolsa = () => {
    if (window.location.hash) {
      window.location.hash = '';
    }
    setActiveGroupId(null);
    setShowBolsa(true);
  };

  const navigateToGroup = (uuid: string) => {
    const clean = uuid.toLowerCase();
    window.location.hash = `#/g/${clean}`;
    setActiveGroupId(clean);
    setShowBolsa(false);
    setGroupSubTab('gastos');
  };

  // IndexedDB mutation handlers
  const handleSaveSavingsGoal = async (cents: number) => {
    const updated = await storageDbService.saveConfig(cents);
    setConfig(updated);
  };

  const handleSaveIncome = async (item: IncomeItem) => {
    await storageDbService.saveIncome(item);
    setIncomes(await storageDbService.getIncomes());
  };

  const handleDeleteIncome = async (id: string) => {
    await storageDbService.deleteIncome(id);
    setIncomes(await storageDbService.getIncomes());
  };

  const handleSaveFixedExpense = async (item: FixedExpenseItem) => {
    await storageDbService.saveFixedExpense(item);
    setFixedExpenses(await storageDbService.getFixedExpenses());
  };

  const handleDeleteFixedExpense = async (id: string) => {
    await storageDbService.deleteFixedExpense(id);
    setFixedExpenses(await storageDbService.getFixedExpenses());
  };

  const handleSaveSubscription = async (item: SubscriptionItem) => {
    await storageDbService.saveSubscription(item);
    setSubscriptions(await storageDbService.getSubscriptions());
  };

  const handleDeleteSubscription = async (id: string) => {
    await storageDbService.deleteSubscription(id);
    setSubscriptions(await storageDbService.getSubscriptions());
  };

  const handleSaveVariableExpense = async (expense: VariableExpense) => {
    await storageDbService.saveVariableExpense(expense);
    setVariableExpenses(await storageDbService.getVariableExpenses());
  };

  const handleDeleteVariableExpense = async (id: string) => {
    await storageDbService.deleteVariableExpense(id);
    setVariableExpenses(await storageDbService.getVariableExpenses());
  };

  const handleGroupLoaded = useCallback(async (group: SharedGroup) => {
    await storageDbService.upsertSavedGroup({
      id: group.id,
      title: group.title,
      lastVisitedAt: new Date().toISOString(),
      participantCount: group.participants.length,
    });
    setSavedGroups(await storageDbService.getSavedGroups());
  }, []);

  const handleGroupCreated = async (group: SharedGroup) => {
    await handleGroupLoaded(group);
    navigateToGroup(group.id);
  };

  const handleRemoveSavedGroup = async (uuid: string) => {
    await storageDbService.deleteSavedGroup(uuid);
    setSavedGroups(await storageDbService.getSavedGroups());
    if (activeGroupId === uuid) {
      navigateToPersonal();
    }
  };

  const handleSaveInvestment = async (item: StockInvestment) => {
    await storageDbService.saveInvestment(item);
    setInvestments(await storageDbService.getInvestments());
  };

  const handleDeleteInvestment = async (symbol: string) => {
    await storageDbService.deleteInvestment(symbol);
    setInvestments(await storageDbService.getInvestments());
  };

  // Local Backup Export / Import handlers
  const handleRecordExportTime = (isoTime: string) => {
    setLastBackupTime(isoTime);
    try {
      localStorage.setItem('xiviot_last_local_backup', isoTime);
    } catch {
      // ignore
    }
  };

  const handleExportLocalData = async (): Promise<LocalBackupPayload> => {
    return storageDbService.exportAllData();
  };

  const handleImportLocalData = async (payload: LocalBackupPayload) => {
    await storageDbService.restoreAllData(payload);
    await loadLocalData();
  };

  const handleMobileTabPress = (tab: SidebarTab) => {
    if (sidebarTab === tab) {
      setSheetSnap((prev) => (prev === 'min' ? 'mid' : 'min'));
    } else {
      setSidebarTab(tab);
      if (sheetSnap === 'min') setSheetSnap('mid');
    }
  };

  const sheetTitle =
    sidebarTab === 'resumen'
      ? 'Resumen del mes'
      : sidebarTab === 'fijos'
        ? 'Fijos y suscripciones'
        : 'Grupos guardados';

  const sheetMeta =
    sidebarTab === 'resumen'
      ? `Hoy ${formatCents(summary.todayBudgetCents)}`
      : sidebarTab === 'fijos'
        ? formatCents(summary.totalFixedCents + summary.totalSubscriptionsCents)
        : `${savedGroups.length} ${savedGroups.length === 1 ? 'grupo' : 'grupos'}`;

  const sidebarProps = {
    activeTab: sidebarTab,
    config,
    summary,
    incomes,
    fixedExpenses,
    subscriptions,
    savedGroups,
    activeGroupId,
    isIOS,
    isStandalone,
    onSaveSavingsGoal: handleSaveSavingsGoal,
    onSaveIncome: handleSaveIncome,
    onDeleteIncome: handleDeleteIncome,
    onSaveFixedExpense: handleSaveFixedExpense,
    onDeleteFixedExpense: handleDeleteFixedExpense,
    onSaveSubscription: handleSaveSubscription,
    onDeleteSubscription: handleDeleteSubscription,
    onOpenNewGroup: () => setNewGroupOpen(true),
    onOpenGroup: (uuid: string) => {
      navigateToGroup(uuid);
      setSheetSnap('min');
    },
    onRemoveSavedGroup: handleRemoveSavedGroup,
    onOpenIOSGuide: () => setIosGuideOpen(true),
  };

  return (
    <ErrorBoundary>
      <div className="h-[100dvh] w-full overflow-hidden lg:flex bg-neutral-100 dark:bg-[#0f0f0f] text-neutral-950 dark:text-neutral-100">
        {/* Panel lateral izquierdo en Escritorio (lg+) */}
        <aside className="hidden lg:flex lg:flex-col lg:w-[410px] lg:shrink-0 lg:h-full border-r border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-[#171717]/95">
          {/* Cabecera limpia con logotipo, marca Finanzas by XivIoT y volver a la Suite */}
          <div className="px-4 py-3.5 border-b border-neutral-100 dark:border-neutral-800 shrink-0 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="./assets/aistudio/Gemini_Generated_Image_2dzp4o2dzp4o2dzp_7aa4794d.jpg"
                alt="Finanzas by XivIoT"
                className="h-10 w-10 rounded-xl object-cover shrink-0 bg-black"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold tracking-tight text-neutral-950 dark:text-white truncate">
                  Finanzas by XivIoT
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  Presupuesto y cuentas claras
                </p>
              </div>
            </div>
            <BackToSuiteLink />
          </div>

          {/* Cuerpo central con scroll interno discreto */}
          <div className="native-scroll flex-1 min-h-0">
            <SidebarContent {...sidebarProps} />
          </div>

          {/* Barra inferior fija dentro del panel lateral */}
          <nav
            aria-label="Secciones laterales"
            className="grid grid-cols-3 border-t border-neutral-200 dark:border-neutral-800 shrink-0 bg-white dark:bg-[#171717]"
          >
            <button
              type="button"
              onClick={() => setSidebarTab('resumen')}
              className={`min-h-[60px] flex flex-col items-center justify-center gap-1 transition ${
                sidebarTab === 'resumen'
                  ? 'text-neutral-950 dark:text-white font-semibold'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <IconWallet className="w-5 h-5" />
              <span className="text-[11px] leading-none whitespace-nowrap">Resumen</span>
            </button>

            <button
              type="button"
              onClick={() => setSidebarTab('fijos')}
              className={`min-h-[60px] flex flex-col items-center justify-center gap-1 transition ${
                sidebarTab === 'fijos'
                  ? 'text-neutral-950 dark:text-white font-semibold'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <IconRepeat className="w-5 h-5" />
              <span className="text-[11px] leading-none whitespace-nowrap">Fijos y Subs</span>
            </button>

            <button
              type="button"
              onClick={() => setSidebarTab('grupos')}
              className={`min-h-[60px] flex flex-col items-center justify-center gap-1 transition ${
                sidebarTab === 'grupos'
                  ? 'text-neutral-950 dark:text-white font-semibold'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <IconUsers className="w-5 h-5" />
              <span className="text-[11px] leading-none whitespace-nowrap">Grupos</span>
            </button>
          </nav>
        </aside>

        {/* Área principal derecha (sin logotipo superpuesto) */}
        <main className="flex-1 relative h-full min-w-0 flex flex-col">
          {/* Controles flotantes superiores */}
          <header className="top-0 z-20 pt-safe-header px-4 sm:px-6 pb-3 shrink-0">
            <div className="max-w-4xl mx-auto w-full space-y-2.5">
              {/* Fila superior móvil: marca compacta izquierda + Volver a la Suite derecha */}
              <div className="lg:hidden flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <img
                    src="./assets/aistudio/Gemini_Generated_Image_2dzp4o2dzp4o2dzp_7aa4794d.jpg"
                    alt="Finanzas by XivIoT"
                    className="h-7 w-7 rounded-lg object-cover shrink-0 bg-black"
                  />
                  <span className="text-xs font-bold tracking-tight text-neutral-950 dark:text-white truncate min-w-0">
                    Finanzas by XivIoT
                  </span>
                </div>
                <BackToSuiteLink compact />
              </div>

              {/* Fila 1 (Escritorio) / Fila 2 (Móvil): selector compacto izquierda + acciones rápidas derecha */}
              <div className="flex items-center justify-between gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setSwitcherOpen(true)}
                  className="min-h-[44px] flex-1 min-w-0 max-w-[265px] sm:max-w-xs px-3.5 rounded-xl bg-white/92 dark:bg-[#171717]/92 backdrop-blur-md shadow-md ring-1 ring-black/10 dark:ring-white/15 flex items-center justify-between gap-2 text-left text-neutral-950 dark:text-white hover:bg-white dark:hover:bg-[#1c1c1c] transition active:scale-[0.98]"
                >
                  <span className="text-xs sm:text-sm font-semibold leading-tight truncate min-w-0">
                    {activeWorkspaceView === 'group'
                      ? activeGroupTitle
                      : activeWorkspaceView === 'bolsa'
                        ? 'Bolsa en tiempo real'
                        : 'Presupuesto Personal'}
                  </span>
                  <IconChevronDown className="w-4 h-4 text-neutral-500 shrink-0" />
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {!isStandalone && (isInstallable || isIOS) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isInstallable) {
                          install();
                        } else if (isIOS) {
                          setIosGuideOpen(true);
                        }
                      }}
                      className="h-11 w-11 rounded-xl bg-white/92 dark:bg-[#171717]/92 backdrop-blur-md shadow-md ring-1 ring-black/10 dark:ring-white/15 flex items-center justify-center text-neutral-950 dark:text-white hover:bg-white dark:hover:bg-[#1c1c1c] transition active:scale-[0.98]"
                      aria-label="Instalar aplicación"
                      title="Instalar aplicación"
                    >
                      <IconDownload className="w-5 h-5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="h-11 w-11 rounded-xl bg-white/92 dark:bg-[#171717]/92 backdrop-blur-md shadow-md ring-1 ring-black/10 dark:ring-white/15 flex items-center justify-center text-neutral-950 dark:text-white hover:bg-white dark:hover:bg-[#1c1c1c] transition active:scale-[0.98]"
                    aria-label="Exportar e importar copia de seguridad"
                    title="Exportar e importar copia de seguridad"
                  >
                    <IconArchive className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="h-11 w-11 rounded-xl bg-white/92 dark:bg-[#171717]/92 backdrop-blur-md shadow-md ring-1 ring-black/10 dark:ring-white/15 flex items-center justify-center text-neutral-950 dark:text-white hover:bg-white dark:hover:bg-[#1c1c1c] transition active:scale-[0.98]"
                    aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                    title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
                  >
                    {theme === 'dark' ? (
                      <IconSun className="w-5 h-5" />
                    ) : (
                      <IconMoon className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Fila 2: selector segmentado rápido */}
              <div className="flex items-center justify-between gap-2">
                {activeGroupId === null ? (
                  <div className="rounded-2xl p-1 bg-white/90 dark:bg-[#171717]/90 backdrop-blur-md shadow-sm ring-1 ring-black/10 dark:ring-white/15 grid grid-cols-4 w-full sm:w-auto sm:inline-grid">
                    {(
                      [
                        { id: 'hoy', label: 'Hoy' },
                        { id: 'semana', label: 'Semana' },
                        { id: 'mes', label: 'Mes' },
                      ] as const
                    ).map((tab) => {
                      const active = !showBolsa && horizon === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setShowBolsa(false);
                            setHorizon(tab.id);
                          }}
                          className={`min-h-[44px] px-2 sm:px-5 rounded-xl text-xs font-semibold transition whitespace-nowrap truncate ${
                            active
                              ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setShowBolsa(true)}
                      className={`min-h-[44px] px-2 sm:px-5 rounded-xl text-xs font-semibold transition whitespace-nowrap truncate ${
                        showBolsa
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                          : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                      }`}
                    >
                      Bolsa
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl p-1 bg-white/90 dark:bg-[#171717]/90 backdrop-blur-md shadow-sm ring-1 ring-black/10 dark:ring-white/15 grid grid-cols-3 w-full sm:w-auto sm:inline-grid">
                    {(
                      [
                        { id: 'gastos', label: 'Gastos' },
                        { id: 'liquidacion', label: 'Liquidación' },
                        { id: 'participantes', label: 'Participantes' },
                      ] as const
                    ).map((tab) => {
                      const active = groupSubTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setGroupSubTab(tab.id)}
                          className={`min-h-[44px] px-2 sm:px-4 rounded-xl text-xs font-semibold transition whitespace-nowrap truncate ${
                            active
                              ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {!isOnline && (
                  <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0">
                    Sin conexión · Modo local
                  </span>
                )}
              </div>
            </div>
          </header>

          {/* Escenario principal centrado */}
          <div className="native-scroll flex-1 min-h-0 px-4 sm:px-6 pt-3 pb-44 lg:pb-24">
            <div className="max-w-4xl mx-auto w-full">
              {!dbLoaded ? (
                <div className="rounded-3xl bg-white/95 dark:bg-[#171717]/95 border border-neutral-200 dark:border-neutral-800 p-8 text-center">
                  <p className="text-sm text-neutral-500 dark:text-neutral-400">
                    Cargando presupuesto...
                  </p>
                </div>
              ) : activeWorkspaceView === 'bolsa' ? (
                <StockMarketStage
                  investments={investments}
                  onSaveInvestment={handleSaveInvestment}
                  onDeleteInvestment={handleDeleteInvestment}
                />
              ) : activeGroupId === null ? (
                <PersonalDashboard
                  horizon={horizon}
                  summary={summary}
                  subscriptions={subscriptions}
                  variableExpenses={variableExpenses}
                  hasConfiguredBudget={
                    incomes.length > 0 ||
                    fixedExpenses.length > 0 ||
                    subscriptions.length > 0 ||
                    config.monthlySavingsGoalCents > 0
                  }
                  onOpenFijosTab={() => {
                    setSidebarTab('fijos');
                    setSheetSnap('full');
                  }}
                  onEditExpense={(expense) => {
                    setEditingExpense(expense);
                    setQuickExpenseOpen(true);
                  }}
                  onDeleteExpense={handleDeleteVariableExpense}
                  onOpenQuickAdd={() => {
                    setEditingExpense(null);
                    setQuickExpenseOpen(true);
                  }}
                />
              ) : (
                <GroupRoomStage
                  groupId={activeGroupId}
                  activeSubTab={groupSubTab}
                  deductedGroupExpenseIds={deductedGroupExpenseIds}
                  onGroupLoaded={handleGroupLoaded}
                  onDeductShareToPersonalBudget={handleSaveVariableExpense}
                  onReturnToPersonal={navigateToPersonal}
                />
              )}

              {/* Pie de página permanente con acceso directo a Donación (Ko-fi) */}
              <footer className="mt-8 pt-5 border-t border-neutral-200/80 dark:border-neutral-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                <p className="text-center sm:text-left">
                  <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                    Finanzas by XivIoT
                  </span>{' '}
                  · Privado en tu dispositivo, sin cuentas ni anuncios
                </p>
                <a
                  href={KOFI_DONATION_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Hacer una donación en Ko-fi"
                  className="min-h-[44px] px-4 rounded-xl bg-white/95 dark:bg-[#171717]/95 border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-[#1c1c1c] shadow-sm inline-flex items-center justify-center gap-2 transition active:scale-[0.98] shrink-0"
                >
                  <IconCoffee className="w-4 h-4 shrink-0" />
                  <span>Donación</span>
                </a>
              </footer>
            </div>
          </div>

          {/* Notificación flotante no intrusiva de Ko-fi */}
          <KofiDonationToast hasFabVisible={activeWorkspaceView === 'personal'} />

          {/* Botón flotante principal (+) para apuntar gasto rápido en <3s */}
          {activeWorkspaceView === 'personal' && (
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setQuickExpenseOpen(true);
              }}
              className="fixed lg:absolute right-4 sm:right-6 bottom-[calc(128px+env(safe-area-inset-bottom,0px))] lg:bottom-6 z-20 min-h-[48px] h-14 px-5 rounded-2xl bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 shadow-xl flex items-center justify-center gap-2 font-semibold text-sm transition active:scale-[0.98]"
              aria-label="Apuntar gasto rápido"
            >
              <IconPlus className="w-5 h-5" />
              <span>Gasto</span>
            </button>
          )}
        </main>

        {/* Hoja inferior deslizable en Móvil (< lg) */}
        <MobileBottomSheet
          title={sheetTitle}
          meta={sheetMeta}
          snap={sheetSnap}
          onSnapChange={setSheetSnap}
        >
          <SidebarContent {...sidebarProps} />
        </MobileBottomSheet>

        {/* Barra inferior fija en Móvil (< lg) */}
        <nav
          aria-label="Navegación inferior"
          className="lg:hidden fixed inset-x-0 bottom-0 z-40 h-[calc(64px+env(safe-area-inset-bottom,0px))] pb-safe grid grid-cols-3 bg-white/95 dark:bg-[#171717]/95 backdrop-blur-xl border-t border-neutral-200 dark:border-neutral-800"
        >
          <button
            type="button"
            onClick={() => handleMobileTabPress('resumen')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition ${
              sidebarTab === 'resumen'
                ? 'text-neutral-950 dark:text-white font-semibold'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <IconWallet className="w-5 h-5" />
            <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
              Resumen
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleMobileTabPress('fijos')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition ${
              sidebarTab === 'fijos'
                ? 'text-neutral-950 dark:text-white font-semibold'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <IconRepeat className="w-5 h-5" />
            <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
              Fijos
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleMobileTabPress('grupos')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition ${
              sidebarTab === 'grupos'
                ? 'text-neutral-950 dark:text-white font-semibold'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <IconUsers className="w-5 h-5" />
            <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
              Grupos
            </span>
          </button>
        </nav>

        {/* Modales */}
        <QuickExpenseModal
          open={quickExpenseOpen}
          editingExpense={editingExpense}
          onClose={() => {
            setQuickExpenseOpen(false);
            setEditingExpense(null);
          }}
          onSave={handleSaveVariableExpense}
        />

        <SettingsBackupModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          lastBackupTime={lastBackupTime}
          onExportData={handleExportLocalData}
          onImportData={handleImportLocalData}
          onRecordExportTime={handleRecordExportTime}
          isInstallable={isInstallable}
          isStandalone={isStandalone}
          isIOS={isIOS}
          onInstallPWA={install}
        />

        <NewGroupModal
          open={newGroupOpen}
          onClose={() => setNewGroupOpen(false)}
          onCreated={handleGroupCreated}
        />

        <ContextSwitcherModal
          open={switcherOpen}
          activeGroupId={activeGroupId}
          activeView={activeWorkspaceView}
          savedGroups={savedGroups}
          onClose={() => setSwitcherOpen(false)}
          onSelectPersonal={navigateToPersonal}
          onSelectBolsa={navigateToBolsa}
          onSelectGroup={navigateToGroup}
          onOpenNewGroup={() => setNewGroupOpen(true)}
        />

        <IOSInstallModal open={iosGuideOpen} onClose={() => setIosGuideOpen(false)} />
      </div>
    </ErrorBoundary>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackToSuiteLink } from './components/BackToSuiteLink';
import { ContextSwitcherModal } from './components/ContextSwitcherModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GroupRoomStage, type GroupSubTab } from './components/GroupRoomStage';
import {
  IconArchive,
  IconChevronDown,
  IconCoffee,
  IconDownload,
  IconMoon,
  IconPlus,
  IconRepeat,
  IconSun,
  IconTrendingUp,
  IconUsers,
  IconWallet,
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

  // Global Escape handler for open modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (iosGuideOpen) setIosGuideOpen(false);
      else if (newGroupOpen) setNewGroupOpen(false);
      else if (settingsOpen) setSettingsOpen(false);
      else if (switcherOpen) setSwitcherOpen(false);
      else if (quickExpenseOpen) {
        setQuickExpenseOpen(false);
        setEditingExpense(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [iosGuideOpen, newGroupOpen, settingsOpen, switcherOpen, quickExpenseOpen]);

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

  const showDesktopSidePanel = activeWorkspaceView !== 'bolsa';

  useEffect(() => {
    document.title =
      activeWorkspaceView === 'group'
        ? `${activeGroupTitle} · Finanzas by XivIoT`
        : activeWorkspaceView === 'bolsa'
          ? 'Bolsa en tiempo real · Finanzas by XivIoT'
          : 'Finanzas by XivIoT – Presupuesto, Bolsa y Gastos';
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
    setSheetSnap('min');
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

  const handleDesktopRailPress = (dest: SidebarTab | 'bolsa') => {
    if (dest === 'bolsa') {
      navigateToBolsa();
      return;
    }
    setShowBolsa(false);
    setSidebarTab(dest);
    if (dest !== 'grupos' && activeGroupId !== null) {
      navigateToPersonal();
    }
  };

  const handleMobileTabPress = (dest: SidebarTab | 'bolsa') => {
    if (dest === 'bolsa') {
      navigateToBolsa();
      return;
    }
    if (showBolsa) {
      setShowBolsa(false);
      setSidebarTab(dest);
      setSheetSnap('mid');
      return;
    }
    if (sidebarTab === dest) {
      setSheetSnap((prev) => (prev === 'min' ? 'mid' : 'min'));
    } else {
      setSidebarTab(dest);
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

  const railDestinations: Array<{
    id: SidebarTab | 'bolsa';
    label: string;
    icon: typeof IconWallet;
    active: boolean;
  }> = [
    {
      id: 'resumen',
      label: 'Resumen',
      icon: IconWallet,
      active: !showBolsa && sidebarTab === 'resumen',
    },
    {
      id: 'fijos',
      label: 'Fijos',
      icon: IconRepeat,
      active: !showBolsa && sidebarTab === 'fijos',
    },
    {
      id: 'grupos',
      label: 'Grupos',
      icon: IconUsers,
      active: !showBolsa && (sidebarTab === 'grupos' || activeGroupId !== null),
    },
    {
      id: 'bolsa',
      label: 'Bolsa',
      icon: IconTrendingUp,
      active: showBolsa,
    },
  ];

  return (
    <ErrorBoundary>
      <div className="h-[100dvh] w-full overflow-hidden lg:flex bg-[var(--md-surface)] text-[var(--md-on-surface)]">
        {/* M3 Navigation Rail en Escritorio (lg+) */}
        <aside
          aria-label="Navegación principal"
          className="hidden lg:flex lg:flex-col lg:items-center lg:justify-between lg:w-[88px] lg:shrink-0 lg:h-full py-4 border-r border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]"
        >
          {/* Marca */}
          <div className="flex flex-col items-center gap-3 w-full">
            <button
              type="button"
              onClick={navigateToPersonal}
              aria-label="Finanzas by XivIoT"
              title="Finanzas by XivIoT"
              className="rounded-2xl overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              <img
                src="./assets/aistudio/Gemini_Generated_Image_2dzp4o2dzp4o2dzp_7aa4794d.jpg"
                alt="Finanzas by XivIoT"
                width="40"
                height="40"
                className="h-10 w-10 rounded-2xl object-cover bg-[var(--md-surface-container-highest)]"
              />
            </button>

            <nav aria-label="Destinos" className="mt-4 flex flex-col items-center gap-2.5 w-full px-2">
              {railDestinations.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleDesktopRailPress(item.id)}
                    aria-current={item.active ? 'page' : undefined}
                    className="group w-full flex flex-col items-center gap-1 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] rounded-2xl"
                  >
                    <span
                      className={`h-8 w-14 rounded-full flex items-center justify-center md-transition ${
                        item.active
                          ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                          : 'text-[var(--md-on-surface-variant)] group-hover:bg-[var(--md-surface-container-high)] group-hover:text-[var(--md-on-surface)]'
                      }`}
                    >
                      <Icon width={20} height={20} className="w-5 h-5" />
                    </span>
                    <span
                      className={`text-[11px] leading-none whitespace-nowrap md-transition ${
                        item.active
                          ? 'font-semibold text-[var(--md-on-surface)]'
                          : 'font-medium text-[var(--md-on-surface-variant)]'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Utilidades inferiores */}
          <div className="flex flex-col items-center gap-2">
            {!isStandalone && (isInstallable || isIOS) && (
              <button
                type="button"
                onClick={() => {
                  if (isInstallable) install();
                  else if (isIOS) setIosGuideOpen(true);
                }}
                aria-label="Instalar aplicación"
                title="Instalar aplicación"
                className="h-11 w-11 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
              >
                <IconDownload width={20} height={20} className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Exportar e importar copia de seguridad"
              title="Copia de seguridad local"
              className="h-11 w-11 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              <IconArchive width={20} height={20} className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
              className="h-11 w-11 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              {theme === 'dark' ? (
                <IconSun width={20} height={20} className="w-5 h-5" />
              ) : (
                <IconMoon width={20} height={20} className="w-5 h-5" />
              )}
            </button>

            <BackToSuiteLink iconOnly />
          </div>
        </aside>

        {/* Panel lateral contextual de Resumen/Fijos/Grupos (oculto en vista Bolsa para ampliar el gráfico) */}
        {showDesktopSidePanel && (
          <aside className="hidden lg:flex lg:flex-col lg:w-[340px] xl:w-[368px] lg:shrink-0 lg:h-full border-r border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]/70">
            <div className="px-4 py-3.5 border-b border-[var(--md-outline-variant)]/35 shrink-0 flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-sm font-bold tracking-tight text-[var(--md-on-surface)] truncate">
                  Finanzas by XivIoT
                </p>
                <p className="text-[11px] text-[var(--md-on-surface-variant)] truncate">
                  Presupuesto y cuentas claras
                </p>
              </div>
              <BackToSuiteLink />
            </div>

            <div className="native-scroll flex-1 min-h-0 overflow-y-auto">
              <SidebarContent {...sidebarProps} />
            </div>
          </aside>
        )}

        {/* Área principal derecha */}
        <main className="flex-1 relative h-full min-w-0 flex flex-col bg-[var(--md-surface)]">
          {/* Cabecera compacta glassmorphic */}
          <header className="top-0 z-20 shrink-0 bg-[var(--md-bar-glass)] backdrop-blur-md border-b border-[var(--md-outline-variant)]/35 pt-safe">
            <div className={`${showDesktopSidePanel ? 'max-w-4xl' : 'max-w-6xl'} mx-auto w-full px-4 sm:px-6`}>
              {/* Fila superior móvil (< lg): marca compacta + Volver a la Suite */}
              <div className="lg:hidden h-14 flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <img
                    src="./assets/aistudio/Gemini_Generated_Image_2dzp4o2dzp4o2dzp_7aa4794d.jpg"
                    alt="Finanzas by XivIoT"
                    width="28"
                    height="28"
                    className="h-7 w-7 rounded-xl object-cover shrink-0 bg-[var(--md-surface-container-highest)]"
                  />
                  <span className="text-xs font-bold tracking-tight text-[var(--md-on-surface)] truncate min-w-0">
                    Finanzas by XivIoT
                  </span>
                </div>
                <BackToSuiteLink compact />
              </div>

              {/* Barra de contexto y controles */}
              <div className="py-2.5 lg:py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setSwitcherOpen(true)}
                      className="min-h-[44px] flex-1 min-w-0 max-w-[280px] sm:max-w-xs px-4 rounded-full bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/45 flex items-center justify-between gap-2 text-left text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                    >
                      <span className="text-xs sm:text-sm font-semibold leading-tight truncate min-w-0">
                        {activeWorkspaceView === 'group'
                          ? activeGroupTitle
                          : activeWorkspaceView === 'bolsa'
                            ? 'Bolsa en tiempo real'
                            : 'Presupuesto Personal'}
                      </span>
                      <IconChevronDown
                        width={16}
                        height={16}
                        className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0"
                      />
                    </button>

                    {!showDesktopSidePanel && (
                      <div className="hidden lg:flex items-center gap-2 min-w-0">
                        <span className="text-xs font-medium text-[var(--md-on-surface-variant)] whitespace-nowrap">
                          Finanzas by XivIoT
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    {!showDesktopSidePanel && (
                      <div className="hidden lg:block">
                        <BackToSuiteLink />
                      </div>
                    )}

                    {!isStandalone && (isInstallable || isIOS) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isInstallable) install();
                          else if (isIOS) setIosGuideOpen(true);
                        }}
                        className="lg:hidden h-11 w-11 rounded-full bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/45 flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] md-transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                        aria-label="Instalar aplicación"
                        title="Instalar aplicación"
                      >
                        <IconDownload width={18} height={18} className="w-[18px] h-[18px]" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="lg:hidden h-11 w-11 rounded-full bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/45 flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] md-transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                      aria-label="Exportar e importar copia de seguridad"
                      title="Exportar e importar copia de seguridad"
                    >
                      <IconArchive width={18} height={18} className="w-[18px] h-[18px]" />
                    </button>

                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="lg:hidden h-11 w-11 rounded-full bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/45 flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] md-transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                      aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                      title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
                    >
                      {theme === 'dark' ? (
                        <IconSun width={18} height={18} className="w-[18px] h-[18px]" />
                      ) : (
                        <IconMoon width={18} height={18} className="w-[18px] h-[18px]" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Selector segmentado M3 (rounded-full) */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  {activeGroupId === null ? (
                    <div
                      role="tablist"
                      aria-label="Vista temporal"
                      className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 grid grid-cols-4 w-full sm:w-auto sm:inline-grid"
                    >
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
                            role="tab"
                            aria-selected={active}
                            onClick={() => {
                              setShowBolsa(false);
                              setHorizon(tab.id);
                            }}
                            className={`min-h-[40px] sm:min-h-[44px] px-2 sm:px-5 rounded-full text-xs font-semibold md-transition whitespace-nowrap truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
                              active
                                ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                                : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        role="tab"
                        aria-selected={showBolsa}
                        onClick={navigateToBolsa}
                        className={`min-h-[40px] sm:min-h-[44px] px-2 sm:px-5 rounded-full text-xs font-semibold md-transition whitespace-nowrap truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
                          showBolsa
                            ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                            : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                        }`}
                      >
                        Bolsa
                      </button>
                    </div>
                  ) : (
                    <div
                      role="tablist"
                      aria-label="Secciones del grupo"
                      className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 grid grid-cols-3 w-full sm:w-auto sm:inline-grid"
                    >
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
                            role="tab"
                            aria-selected={active}
                            onClick={() => setGroupSubTab(tab.id)}
                            className={`min-h-[40px] sm:min-h-[44px] px-2 sm:px-4 rounded-full text-xs font-semibold md-transition whitespace-nowrap truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
                              active
                                ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                                : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {!isOnline && (
                    <span className="text-[11px] font-medium text-[var(--md-warning)] whitespace-nowrap shrink-0">
                      Sin conexión · Modo local
                    </span>
                  )}
                </div>
              </div>
            </div>
          </header>

          {/* Escenario principal centrado */}
          <div
            className={`native-scroll flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pt-4 ${
              activeWorkspaceView === 'bolsa' ? 'pb-28 lg:pb-12' : 'pb-44 lg:pb-24'
            }`}
          >
            <div className={`${showDesktopSidePanel ? 'max-w-4xl' : 'max-w-6xl'} mx-auto w-full`}>
              {!dbLoaded ? (
                <div className="rounded-[28px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 p-8 text-center">
                  <p className="text-sm text-[var(--md-on-surface-variant)]">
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
              <footer className="mt-8 pt-5 border-t border-[var(--md-outline-variant)]/40 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--md-on-surface-variant)]">
                <p className="text-center sm:text-left">
                  <span className="font-semibold text-[var(--md-on-surface)]">
                    Finanzas by XivIoT
                  </span>{' '}
                  · Privado en tu dispositivo, sin cuentas ni anuncios
                </p>
                <a
                  href={KOFI_DONATION_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Hacer una donación en Ko-fi"
                  className="min-h-[44px] px-4 rounded-full bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/45 text-xs font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] inline-flex items-center justify-center gap-2 md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] shrink-0"
                >
                  <IconCoffee width={16} height={16} className="w-4 h-4 shrink-0" />
                  <span>Donación</span>
                </a>
              </footer>
            </div>
          </div>

          {/* Notificación flotante no intrusiva de Ko-fi */}
          <KofiDonationToast
            hasFabVisible={activeWorkspaceView === 'personal'}
            sidebarVisible={showDesktopSidePanel}
          />

          {/* FAB M3 principal para apuntar gasto rápido */}
          {activeWorkspaceView === 'personal' && (
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setQuickExpenseOpen(true);
              }}
              className="fixed lg:absolute right-4 sm:right-6 bottom-[calc(132px+env(safe-area-inset-bottom,0px))] lg:bottom-6 z-20 h-14 px-5 rounded-2xl bg-[var(--md-secondary)] text-[var(--md-on-secondary)] hover:opacity-92 shadow-md flex items-center justify-center gap-2 font-semibold text-sm md-transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
              aria-label="Apuntar gasto rápido"
            >
              <IconPlus width={20} height={20} className="w-5 h-5" />
              <span>Gasto</span>
            </button>
          )}
        </main>

        {/* Hoja inferior deslizable en Móvil (< lg) */}
        {activeWorkspaceView !== 'bolsa' && (
          <MobileBottomSheet
            title={sheetTitle}
            meta={sheetMeta}
            snap={sheetSnap}
            onSnapChange={setSheetSnap}
          >
            <SidebarContent {...sidebarProps} />
          </MobileBottomSheet>
        )}

        {/* M3 Bottom Navigation Bar en Móvil (< lg) */}
        <nav
          aria-label="Navegación inferior"
          className="lg:hidden fixed inset-x-0 bottom-0 z-40 h-[calc(68px+env(safe-area-inset-bottom,0px))] pb-safe grid grid-cols-4 bg-[var(--md-surface-container-low)]/96 backdrop-blur-md border-t border-[var(--md-outline-variant)]/45"
        >
          {railDestinations.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleMobileTabPress(item.id)}
                aria-current={item.active ? 'page' : undefined}
                className="min-h-[48px] flex flex-col items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--md-primary)]"
              >
                <span
                  className={`h-8 w-14 rounded-full flex items-center justify-center md-transition ${
                    item.active
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  <Icon width={20} height={20} className="w-5 h-5" />
                </span>
                <span
                  className={`text-[11px] leading-none whitespace-nowrap ${
                    item.active
                      ? 'font-semibold text-[var(--md-on-surface)]'
                      : 'font-medium text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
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

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ContextSwitcherModal } from './components/ContextSwitcherModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GroupRoomStage, type GroupSubTab } from './components/GroupRoomStage';
import {
  IconCloud,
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
import { usePWAInstall } from './hooks/usePWAInstall';
import { useTheme } from './hooks/useTheme';
import { isValidUuidV4, testFirestoreConnection } from './services/firebaseService';
import {
  connectGoogleDrive,
  disconnectGoogleDrive,
  downloadBackupFromDrive,
  hasDriveToken,
  subscribeDriveAuth,
  uploadBackupToDrive,
  type DriveConnectionState,
} from './services/googleDriveBackupService';
import { storageDbService } from './services/storageDbService';
import type {
  BudgetConfig,
  FixedExpenseItem,
  IncomeItem,
  SavedGroupLink,
  SharedGroup,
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

  // Modals
  const [quickExpenseOpen, setQuickExpenseOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<VariableExpense | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  // Google Drive Backup State
  const [driveState, setDriveState] = useState<DriveConnectionState>({
    connected: false,
    userEmail: null,
    displayName: null,
  });
  const [lastBackupTime, setLastBackupTime] = useState<string | null>(() => {
    try {
      return localStorage.getItem('xiviot_last_drive_backup');
    } catch {
      return null;
    }
  });
  const [autoSyncStatus, setAutoSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadLocalData = useCallback(async () => {
    const [cfg, inc, fix, sub, vars, grps] = await Promise.all([
      storageDbService.getConfig(),
      storageDbService.getIncomes(),
      storageDbService.getFixedExpenses(),
      storageDbService.getSubscriptions(),
      storageDbService.getVariableExpenses(),
      storageDbService.getSavedGroups(),
    ]);
    setConfig(cfg);
    setIncomes(inc);
    setFixedExpenses(fix);
    setSubscriptions(sub);
    setVariableExpenses(vars);
    setSavedGroups(grps);
    setDbLoaded(true);
  }, []);

  // Boot: load IndexedDB + test Firestore connection + listen to hash changes + Drive auth
  useEffect(() => {
    loadLocalData();
    testFirestoreConnection();

    const handleHashChange = () => {
      setActiveGroupId(parseGroupIdFromHash());
    };
    window.addEventListener('hashchange', handleHashChange);

    const unsubDrive = subscribeDriveAuth((state) => {
      setDriveState(state);
    });

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      unsubDrive();
    };
  }, [loadLocalData]);

  // Debounced automatic upload to Google Drive when local IndexedDB changes
  useEffect(() => {
    const unsubChanges = storageDbService.subscribeChanges(() => {
      if (!hasDriveToken()) return;
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      setAutoSyncStatus('syncing');
      syncTimerRef.current = setTimeout(async () => {
        try {
          const payload = await storageDbService.exportAllData();
          const result = await uploadBackupToDrive(payload);
          setLastBackupTime(result.modifiedTime);
          try {
            localStorage.setItem('xiviot_last_drive_backup', result.modifiedTime);
          } catch {
            // ignore
          }
          setAutoSyncStatus('synced');
        } catch {
          setAutoSyncStatus('error');
        }
      }, 3500);
    });

    return () => {
      unsubChanges();
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, []);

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

  useEffect(() => {
    document.title = activeGroupId
      ? `${activeGroupTitle} · Finanzas by XivIoT`
      : 'Finanzas by XivIoT – Presupuesto y Gastos en Grupo';
  }, [activeGroupId, activeGroupTitle]);

  // Navigation handlers
  const navigateToPersonal = () => {
    if (window.location.hash) {
      window.location.hash = '';
    }
    setActiveGroupId(null);
  };

  const navigateToGroup = (uuid: string) => {
    const clean = uuid.toLowerCase();
    window.location.hash = `#/g/${clean}`;
    setActiveGroupId(clean);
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

  // Google Drive Backup handlers
  const handleConnectDrive = async () => {
    const state = await connectGoogleDrive();
    setDriveState(state);
  };

  const handleDisconnectDrive = async () => {
    await disconnectGoogleDrive();
    setDriveState({ connected: false, userEmail: null, displayName: null });
    setAutoSyncStatus('idle');
  };

  const handleManualBackup = async () => {
    const payload = await storageDbService.exportAllData();
    const res = await uploadBackupToDrive(payload);
    setLastBackupTime(res.modifiedTime);
    try {
      localStorage.setItem('xiviot_last_drive_backup', res.modifiedTime);
    } catch {
      // ignore
    }
    setAutoSyncStatus('synced');
  };

  const handleRestoreBackup = async () => {
    const res = await downloadBackupFromDrive();
    if (!res) {
      throw new Error('No se encontró ningún archivo backup_presupuesto.json en tu Google Drive.');
    }
    await storageDbService.restoreAllData(res.payload);
    await loadLocalData();
    setLastBackupTime(res.modifiedTime);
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
          {/* Cabecera limpia con logotipo y marca Finanzas by XivIoT */}
          <div className="px-5 py-4 border-b border-neutral-100 dark:border-neutral-800 shrink-0 flex items-center gap-3">
            <img
              src="./assets/aistudio/Gemini_Generated_Image_2dzp4o2dzp4o2dzp_7aa4794d.jpg"
              alt="Finanzas by XivIoT"
              className="h-11 w-11 rounded-xl object-cover shrink-0 bg-black"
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
            <div className="max-w-4xl mx-auto w-full space-y-3">
              {/* Fila 1: selector compacto izquierda + acciones rápidas derecha */}
              <div className="flex items-center justify-between gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setSwitcherOpen(true)}
                  className="min-h-[46px] flex-1 min-w-0 max-w-[265px] sm:max-w-xs px-3 sm:px-3.5 py-1.5 rounded-xl bg-white/92 dark:bg-[#171717]/92 backdrop-blur-md shadow-md ring-1 ring-black/10 dark:ring-white/15 flex items-center gap-2.5 text-left text-neutral-950 dark:text-white hover:bg-white dark:hover:bg-[#1c1c1c] transition active:scale-[0.98]"
                >
                  <img
                    src="./assets/aistudio/Gemini_Generated_Image_2dzp4o2dzp4o2dzp_7aa4794d.jpg"
                    alt="Finanzas by XivIoT"
                    className="h-7 w-7 rounded-lg object-cover shrink-0 bg-black lg:hidden"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[10px] font-semibold tracking-wide text-neutral-500 dark:text-neutral-400 leading-tight truncate">
                      Finanzas by XivIoT
                    </span>
                    <span className="block text-xs sm:text-sm font-semibold leading-tight truncate">
                      {activeGroupId ? activeGroupTitle : 'Presupuesto Personal'}
                    </span>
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
                    aria-label="Ajustes y copia en Google Drive"
                    title="Ajustes y copia en Google Drive"
                  >
                    <IconCloud className="w-5 h-5" />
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
                  <div className="rounded-2xl p-1 bg-white/90 dark:bg-[#171717]/90 backdrop-blur-md shadow-sm ring-1 ring-black/10 dark:ring-white/15 grid grid-cols-3 w-full sm:w-auto sm:inline-grid">
                    {(
                      [
                        { id: 'hoy', label: 'Hoy' },
                        { id: 'semana', label: 'Semana' },
                        { id: 'mes', label: 'Mes' },
                      ] as const
                    ).map((tab) => {
                      const active = horizon === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setHorizon(tab.id)}
                          className={`min-h-[44px] px-2.5 sm:px-5 rounded-xl text-xs font-semibold transition whitespace-nowrap truncate ${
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
          <KofiDonationToast hasFabVisible={activeGroupId === null} />

          {/* Botón flotante principal (+) para apuntar gasto rápido en <3s */}
          {activeGroupId === null && (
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
          driveState={driveState}
          lastBackupTime={lastBackupTime}
          autoSyncStatus={autoSyncStatus}
          onConnectDrive={handleConnectDrive}
          onDisconnectDrive={handleDisconnectDrive}
          onManualBackup={handleManualBackup}
          onRestoreBackup={handleRestoreBackup}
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
          savedGroups={savedGroups}
          onClose={() => setSwitcherOpen(false)}
          onSelectPersonal={navigateToPersonal}
          onSelectGroup={navigateToGroup}
          onOpenNewGroup={() => setNewGroupOpen(true)}
        />

        <IOSInstallModal open={iosGuideOpen} onClose={() => setIosGuideOpen(false)} />
      </div>
    </ErrorBoundary>
  );
}

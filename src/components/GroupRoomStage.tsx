import { useEffect, useMemo, useState } from 'react';
import {
  addGroupExpense,
  addGroupParticipant,
  deleteGroupExpense,
  subscribeToSharedGroup,
} from '../services/firebaseService';
import {
  getLocalIdentityForGroup,
  setLocalIdentityForGroup,
} from '../services/storageDbService';
import type { SharedGroup, SharedGroupExpense, VariableExpense } from '../types/budget';
import {
  calculateGroupBalances,
  calculateGroupSettlements,
  calculateParticipantShareCents,
  formatCents,
  formatShortDateES,
  getTodayISO,
  parseAmountToCents,
} from '../utils/budgetMath';
import {
  IconAlertTriangle,
  IconCheck,
  IconCheckCircle,
  IconClose,
  IconCopy,
  IconPlus,
  IconShare,
  IconTrash,
} from './Icons';

export type GroupSubTab = 'gastos' | 'liquidacion' | 'participantes';

interface GroupRoomStageProps {
  groupId: string;
  activeSubTab: GroupSubTab;
  deductedGroupExpenseIds: Set<string>;
  onGroupLoaded: (group: SharedGroup) => void;
  onDeductShareToPersonalBudget: (expense: VariableExpense) => Promise<void>;
  onReturnToPersonal: () => void;
}

const inputCls =
  'min-h-[44px] rounded-2xl bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/60 px-3.5 text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)] focus:border-transparent';

export function GroupRoomStage({
  groupId,
  activeSubTab,
  deductedGroupExpenseIds,
  onGroupLoaded,
  onDeductShareToPersonalBudget,
  onReturnToPersonal,
}: GroupRoomStageProps) {
  const [group, setGroup] = useState<SharedGroup | null>(null);
  const [expenses, setExpenses] = useState<SharedGroupExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [identity, setIdentity] = useState<string | null>(() =>
    getLocalIdentityForGroup(groupId)
  );
  const [copiedLink, setCopiedLink] = useState(false);

  // Add expense modal state
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expDesc, setExpDesc] = useState('');
  const [expAmountRaw, setExpAmountRaw] = useState('');
  const [expPaidBy, setExpPaidBy] = useState('');
  const [expSplitMode, setExpSplitMode] = useState<'equal' | 'custom'>('equal');
  const [expSplitBetween, setExpSplitBetween] = useState<string[]>([]);
  const [expCustomSharesRaw, setExpCustomSharesRaw] = useState<Record<string, string>>({});
  const [expDate, setExpDate] = useState(getTodayISO());
  const [deductPersonal, setDeductPersonal] = useState(false);
  const [expError, setExpError] = useState<string | null>(null);
  const [savingExp, setSavingExp] = useState(false);

  // Add participant state
  const [newParticipant, setNewParticipant] = useState('');
  const [addingParticipant, setAddingParticipant] = useState(false);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    setIdentity(getLocalIdentityForGroup(groupId));

    const unsubscribe = subscribeToSharedGroup(
      groupId,
      (loadedGroup) => {
        setGroup(loadedGroup);
        setLoading(false);
        if (loadedGroup) {
          onGroupLoaded(loadedGroup);
        }
      },
      (loadedExpenses) => {
        setExpenses(loadedExpenses);
      },
      (err) => {
        setLoadError(err.message || 'No se pudo cargar la sala del grupo.');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [groupId]);

  useEffect(() => {
    if (!showAddExpense) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAddExpense(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAddExpense]);

  const handleSelectIdentity = (name: string) => {
    setIdentity(name);
    setLocalIdentityForGroup(groupId, name);
  };

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return `#/g/${groupId}`;
    return `${window.location.origin}${window.location.pathname}#/g/${groupId}`;
  }, [groupId]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleShareWhatsAppGroup = () => {
    if (!group) return;
    const text = `Únete a nuestro grupo "${group.title}" en Finanzas by XivIoT para llevar las cuentas claras:\n${shareUrl}`;
    window.location.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const balances = useMemo(() => {
    if (!group) return {};
    return calculateGroupBalances(group.participants, expenses);
  }, [group, expenses]);

  const settlements = useMemo(() => {
    if (!group) return [];
    return calculateGroupSettlements(group.participants, expenses);
  }, [group, expenses]);

  const totalSpentCents = useMemo(
    () =>
      expenses
        .filter((e) => !e.isSettlement)
        .reduce((acc, item) => acc + item.amountCents, 0),
    [expenses]
  );

  const handleShareWhatsAppSettlement = () => {
    if (!group) return;
    const lines =
      settlements.length === 0
        ? ['Todas las cuentas están saldadas.']
        : settlements.map(
            (t) => `• ${t.from} paga ${formatCents(t.amountCents)} a ${t.to}`
          );
    const text = `Resumen de liquidación (${group.title}) · Finanzas by XivIoT\n${lines.join('\n')}\n\nVer grupo: ${shareUrl}`;
    window.location.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const openExpenseForm = () => {
    if (!group) return;
    const defaultPayer =
      identity && group.participants.includes(identity)
        ? identity
        : group.participants[0] ?? '';
    setExpDesc('');
    setExpAmountRaw('');
    setExpPaidBy(defaultPayer);
    setExpSplitMode('equal');
    setExpSplitBetween([...group.participants]);
    const initialCustom: Record<string, string> = {};
    group.participants.forEach((p) => {
      initialCustom[p] = '';
    });
    setExpCustomSharesRaw(initialCustom);
    setExpDate(getTodayISO());
    setDeductPersonal(Boolean(identity));
    setExpError(null);
    setShowAddExpense(true);
  };

  const toggleSplitParticipant = (name: string) => {
    setExpSplitBetween((prev) =>
      prev.includes(name) ? prev.filter((p) => p !== name) : [...prev, name]
    );
  };

  const handleAddExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!group) return;
    setExpError(null);

    const amountCents = parseAmountToCents(expAmountRaw);
    if (!expDesc.trim()) {
      setExpError('Introduce un concepto para el gasto.');
      return;
    }
    if (amountCents <= 0) {
      setExpError('Introduce un importe válido mayor que 0.');
      return;
    }
    if (!expPaidBy) {
      setExpError('Selecciona quién pagó.');
      return;
    }

    let finalSplitBetween = expSplitBetween;
    let customShares: Record<string, number> | undefined;

    if (expSplitMode === 'custom') {
      const shares: Record<string, number> = {};
      let sum = 0;
      const included: string[] = [];
      for (const p of group.participants) {
        const c = parseAmountToCents(expCustomSharesRaw[p] ?? '');
        if (c > 0) {
          shares[p] = c;
          sum += c;
          included.push(p);
        }
      }
      if (included.length === 0 || sum !== amountCents) {
        setExpError(
          `La suma de los importes personalizados (${formatCents(sum)}) debe coincidir con el total (${formatCents(amountCents)}).`
        );
        return;
      }
      finalSplitBetween = included;
      customShares = shares;
    } else if (finalSplitBetween.length === 0) {
      setExpError('Selecciona al menos un participante para repartir el gasto.');
      return;
    }

    setSavingExp(true);
    try {
      const created = await addGroupExpense(groupId, {
        description: expDesc.trim(),
        amountCents,
        paidBy: expPaidBy,
        splitBetween: finalSplitBetween,
        customShares,
        isSettlement: false,
        date: expDate || getTodayISO(),
      });

      if (deductPersonal && identity && finalSplitBetween.includes(identity)) {
        const myShareCents = calculateParticipantShareCents(created, identity);
        if (myShareCents > 0) {
          await onDeductShareToPersonalBudget({
            id: crypto.randomUUID(),
            amountCents: myShareCents,
            note: `${created.description} (${group.title})`,
            category: 'Grupo',
            date: created.date,
            groupId: group.id,
            groupTitle: group.title,
            groupExpenseId: created.id,
            createdAt: new Date().toISOString(),
          });
        }
      }

      setShowAddExpense(false);
    } catch (err) {
      setExpError(err instanceof Error ? err.message : 'No se pudo añadir el gasto.');
    } finally {
      setSavingExp(false);
    }
  };

  const handleSettleDebt = async (from: string, to: string, amountCents: number) => {
    await addGroupExpense(groupId, {
      description: `Liquidación: ${from} → ${to}`,
      amountCents,
      paidBy: from,
      splitBetween: [to],
      isSettlement: true,
      date: getTodayISO(),
    });
  };

  const handleAddParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!group || !newParticipant.trim()) return;
    setAddingParticipant(true);
    try {
      await addGroupParticipant(groupId, group.participants, newParticipant.trim());
      setNewParticipant('');
    } finally {
      setAddingParticipant(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-[28px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 p-8 text-center">
        <p className="text-sm text-[var(--md-on-surface-variant)]">
          Cargando sala de grupo...
        </p>
      </div>
    );
  }

  if (loadError || !group) {
    return (
      <div className="rounded-[28px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 p-8 text-center space-y-4">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-[var(--md-error-container)] text-[var(--md-on-error-container)] flex items-center justify-center">
          <IconAlertTriangle width={22} height={22} className="w-[22px] h-[22px]" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--md-on-surface)]">
          Grupo no encontrado
        </h2>
        <p className="text-xs text-[var(--md-on-surface-variant)]">
          {loadError || 'Verifica que el enlace único del grupo sea correcto.'}
        </p>
        <button
          type="button"
          onClick={onReturnToPersonal}
          className="min-h-[44px] px-5 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] text-sm font-semibold md-transition hover:opacity-90"
        >
          Volver a Presupuesto Personal
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cabecera de sala de grupo */}
      <section className="rounded-[28px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--md-on-surface-variant)] font-tabular">
              Grupo compartido · {group.participants.length} participantes · Total{' '}
              {formatCents(totalSpentCents)}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--md-on-surface)] tracking-tight mt-1">
              {group.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyLink}
              className="min-h-[44px] px-4 rounded-full bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/45 text-xs font-semibold text-[var(--md-on-surface)] flex items-center gap-2 hover:bg-[var(--md-surface-container-highest)] md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              {copiedLink ? (
                <IconCheck width={16} height={16} className="w-4 h-4 text-[var(--md-success)]" />
              ) : (
                <IconCopy width={16} height={16} className="w-4 h-4" />
              )}
              {copiedLink ? 'Enlace copiado' : 'Copiar enlace'}
            </button>
            <button
              type="button"
              onClick={handleShareWhatsAppGroup}
              className="min-h-[44px] px-4 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] text-xs font-semibold flex items-center gap-2 hover:opacity-90 md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              <IconShare width={16} height={16} className="w-4 h-4" />
              WhatsApp
            </button>
          </div>
        </div>

        {/* Selección de identidad sin cuenta */}
        <div className="pt-4 border-t border-[var(--md-outline-variant)]/35 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
              {identity
                ? `Identificado como ${identity} en este dispositivo`
                : 'Elige quién eres en este grupo'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {group.participants.map((p) => {
              const selected = identity === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleSelectIdentity(p)}
                  className={`min-h-[44px] px-4 rounded-full text-xs font-semibold md-transition active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
                    selected
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] border border-[var(--md-outline-variant)]/40 hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Vista: Gastos */}
      {activeSubTab === 'gastos' && (
        <section className="rounded-[24px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--md-outline-variant)]/35 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--md-on-surface)]">
                Gastos del grupo
              </h2>
              <p className="text-xs text-[var(--md-on-surface-variant)] font-tabular mt-0.5">
                {expenses.length} {expenses.length === 1 ? 'movimiento' : 'movimientos'}
              </p>
            </div>
            <button
              type="button"
              onClick={openExpenseForm}
              className="min-h-[44px] px-4 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] hover:opacity-90 text-xs font-semibold flex items-center gap-1.5 md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              <IconPlus width={16} height={16} className="w-4 h-4" />
              Añadir gasto
            </button>
          </div>

          {expenses.length === 0 ? (
            <div className="px-6 py-10 text-center space-y-2">
              <p className="text-sm font-medium text-[var(--md-on-surface)]">
                Aún no hay gastos compartidos
              </p>
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                Añade el primer gasto y compártelo con el grupo al instante.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--md-outline-variant)]/30">
              {expenses.map((exp) => {
                const myShareCents =
                  identity && !exp.isSettlement
                    ? calculateParticipantShareCents(exp, identity)
                    : 0;
                const alreadyDeducted = deductedGroupExpenseIds.has(exp.id);

                return (
                  <div
                    key={exp.id}
                    className="min-h-[68px] px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--md-surface-container)] md-transition"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[var(--md-on-surface)] truncate">
                        {exp.description}
                      </p>
                      <p className="text-xs text-[var(--md-on-surface-variant)] font-tabular mt-0.5">
                        {formatShortDateES(exp.date)} · Pagó {exp.paidBy} ·{' '}
                        {exp.isSettlement
                          ? `Para ${exp.splitBetween.join(', ')}`
                          : `Entre ${exp.splitBetween.length}`}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <div className="text-left sm:text-right">
                        <p className="text-sm font-bold font-tabular text-[var(--md-on-surface)]">
                          {formatCents(exp.amountCents)}
                        </p>
                        {myShareCents > 0 && (
                          <p className="text-[11px] font-tabular text-[var(--md-on-surface-variant)]">
                            Tu parte: {formatCents(myShareCents)}
                          </p>
                        )}
                      </div>

                      {myShareCents > 0 && !alreadyDeducted && (
                        <button
                          type="button"
                          onClick={() =>
                            onDeductShareToPersonalBudget({
                              id: crypto.randomUUID(),
                              amountCents: myShareCents,
                              note: `${exp.description} (${group.title})`,
                              category: 'Grupo',
                              date: exp.date,
                              groupId: group.id,
                              groupTitle: group.title,
                              groupExpenseId: exp.id,
                              createdAt: new Date().toISOString(),
                            })
                          }
                          className="min-h-[44px] px-3.5 rounded-full bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/45 text-[11px] font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] md-transition whitespace-nowrap"
                        >
                          Descontar mi parte
                        </button>
                      )}

                      {alreadyDeducted && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--md-success)] px-2 whitespace-nowrap">
                          <IconCheckCircle width={14} height={14} className="w-3.5 h-3.5 shrink-0" />
                          En tu presupuesto
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => deleteGroupExpense(groupId, exp.id)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-error)] hover:bg-[var(--md-error-container)]/50 md-transition"
                        aria-label={`Eliminar ${exp.description}`}
                      >
                        <IconTrash width={16} height={16} className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Vista: Liquidación */}
      {activeSubTab === 'liquidacion' && (
        <div className="space-y-6">
          <section className="rounded-[24px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--md-outline-variant)]/35 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--md-on-surface)]">
                  Transferencias mínimas sugeridas
                </h2>
                <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                  Deudas simplificadas al menor número posible de pagos
                </p>
              </div>
              <button
                type="button"
                onClick={handleShareWhatsAppSettlement}
                className="min-h-[44px] px-4 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] text-xs font-semibold flex items-center gap-2 hover:opacity-90 md-transition active:scale-[0.98]"
              >
                <IconShare width={16} height={16} className="w-4 h-4" />
                Enviar por WhatsApp
              </button>
            </div>

            {settlements.length === 0 ? (
              <div className="px-6 py-10 text-center flex flex-col items-center gap-2">
                <IconCheckCircle width={22} height={22} className="w-[22px] h-[22px] text-[var(--md-success)]" />
                <p className="text-sm font-medium text-[var(--md-on-surface)]">
                  Cuentas al día. No hay deudas pendientes.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--md-outline-variant)]/30">
                {settlements.map((t, idx) => (
                  <div
                    key={`${t.from}-${t.to}-${idx}`}
                    className="min-h-[64px] px-6 py-3 flex items-center justify-between gap-3"
                  >
                    <p className="text-sm text-[var(--md-on-surface)]">
                      <span className="font-semibold">{t.from}</span> paga{' '}
                      <span className="font-bold font-tabular">{formatCents(t.amountCents)}</span>{' '}
                      a <span className="font-semibold">{t.to}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSettleDebt(t.from, t.to, t.amountCents)}
                      className="min-h-[44px] px-4 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-semibold hover:opacity-90 md-transition shrink-0 active:scale-[0.98]"
                    >
                      Saldar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[24px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--md-outline-variant)]/35">
              <h2 className="text-sm font-semibold text-[var(--md-on-surface)]">
                Balance neto por participante
              </h2>
            </div>
            <div className="divide-y divide-[var(--md-outline-variant)]/30">
              {(() => {
                const maxAbsBalance = Math.max(
                  1,
                  ...group.participants.map((name) => Math.abs(balances[name] ?? 0))
                );
                return group.participants.map((p) => {
                  const bal = balances[p] ?? 0;
                  const barPct =
                    bal === 0 ? 0 : Math.max(8, Math.round((Math.abs(bal) / maxAbsBalance) * 100));
                  return (
                    <div
                      key={p}
                      className="min-h-[60px] px-6 py-3 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <span className="block text-sm font-medium text-[var(--md-on-surface)] truncate">
                          {p} {identity === p ? '(Tú)' : ''}
                        </span>
                        <div className="h-1.5 w-full max-w-[180px] rounded-full bg-[var(--md-surface-container-highest)] overflow-hidden">
                          {barPct > 0 && (
                            <div
                              style={{ width: `${barPct}%` }}
                              className={`h-full rounded-full transition-all duration-300 ${
                                bal < 0 ? 'bg-[var(--md-error)]' : 'bg-[var(--md-success)]'
                              }`}
                            />
                          )}
                        </div>
                      </div>
                      <span
                        className={`text-sm font-bold font-tabular shrink-0 ${
                          bal < 0
                            ? 'text-[var(--md-error)]'
                            : bal > 0
                              ? 'text-[var(--md-success)]'
                              : 'text-[var(--md-on-surface-variant)]'
                        }`}
                      >
                        {formatCents(bal, true)}
                      </span>
                    </div>
                  );
                });
              })()}
            </div>
          </section>
        </div>
      )}

      {/* Vista: Participantes */}
      {activeSubTab === 'participantes' && (
        <section className="rounded-[24px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--md-outline-variant)]/35">
            <h2 className="text-sm font-semibold text-[var(--md-on-surface)]">
              Participantes del grupo
            </h2>
          </div>

          <div className="p-6 border-b border-[var(--md-outline-variant)]/35">
            <form onSubmit={handleAddParticipant} className="flex gap-2">
              <input
                type="text"
                placeholder="Nuevo participante (ej. Marta)"
                value={newParticipant}
                onChange={(e) => setNewParticipant(e.target.value)}
                maxLength={50}
                className={`flex-1 ${inputCls}`}
              />
              <button
                type="submit"
                disabled={addingParticipant}
                className="min-h-[44px] px-5 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] text-xs font-semibold md-transition active:scale-[0.98] disabled:opacity-50"
              >
                Añadir
              </button>
            </form>
          </div>

          <div className="divide-y divide-[var(--md-outline-variant)]/30">
            {group.participants.map((p) => {
              const paid = expenses
                .filter((e) => !e.isSettlement && e.paidBy === p)
                .reduce((acc, e) => acc + e.amountCents, 0);
              const bal = balances[p] ?? 0;

              return (
                <div
                  key={p}
                  className="min-h-[62px] px-6 py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[var(--md-on-surface)]">
                      {p} {identity === p ? '· Tú' : ''}
                    </p>
                    <p className="text-xs text-[var(--md-on-surface-variant)] font-tabular">
                      Total pagado: {formatCents(paid)}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold font-tabular ${
                      bal < 0
                        ? 'text-[var(--md-error)]'
                        : bal > 0
                          ? 'text-[var(--md-success)]'
                          : 'text-[var(--md-on-surface-variant)]'
                    }`}
                  >
                    {formatCents(bal, true)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Modal para añadir gasto al grupo */}
      {showAddExpense && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--md-scrim)] backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Añadir gasto al grupo"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddExpense(false);
          }}
        >
          <div className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container-low)] border-t sm:border border-[var(--md-outline-variant)]/50 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--md-outline-variant)]/35 shrink-0">
              <h2 className="text-lg font-semibold text-[var(--md-on-surface)]">
                Añadir gasto en {group.title}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddExpense(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]"
                aria-label="Cerrar"
              >
                <IconClose width={20} height={20} className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleAddExpenseSubmit}
              className="native-scroll overflow-y-auto p-6 space-y-5 pb-safe"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1.5">
                    Concepto
                  </label>
                  <input
                    type="text"
                    placeholder="Cena, compras, gasolina..."
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    maxLength={100}
                    autoFocus
                    className={`w-full ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1.5">
                    Importe total (€)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={expAmountRaw}
                    onChange={(e) => setExpAmountRaw(e.target.value)}
                    className={`w-full font-bold font-tabular ${inputCls}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1.5">
                    Pagado por
                  </label>
                  <select
                    value={expPaidBy}
                    onChange={(e) => setExpPaidBy(e.target.value)}
                    className={`w-full ${inputCls}`}
                  >
                    {group.participants.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1.5">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className={`w-full font-tabular ${inputCls}`}
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                    Reparto entre participantes
                  </span>
                  <div className="inline-flex rounded-full p-1 bg-[var(--md-surface-container-high)]">
                    <button
                      type="button"
                      onClick={() => setExpSplitMode('equal')}
                      className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold md-transition ${
                        expSplitMode === 'equal'
                          ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                          : 'text-[var(--md-on-surface-variant)]'
                      }`}
                    >
                      Partes iguales
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpSplitMode('custom')}
                      className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold md-transition ${
                        expSplitMode === 'custom'
                          ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                          : 'text-[var(--md-on-surface-variant)]'
                      }`}
                    >
                      Personalizado
                    </button>
                  </div>
                </div>

                {expSplitMode === 'equal' ? (
                  <div className="flex flex-wrap gap-2">
                    {group.participants.map((p) => {
                      const active = expSplitBetween.includes(p);
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => toggleSplitParticipant(p)}
                          className={`min-h-[44px] px-4 rounded-full text-xs font-semibold md-transition ${
                            active
                              ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                              : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] border border-[var(--md-outline-variant)]/45'
                          }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--md-outline-variant)]/30 rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/40 px-4">
                    {group.participants.map((p) => (
                      <div key={p} className="py-2.5 flex items-center justify-between gap-3">
                        <span className="text-sm text-[var(--md-on-surface)]">{p}</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="0,00"
                          value={expCustomSharesRaw[p] ?? ''}
                          onChange={(e) =>
                            setExpCustomSharesRaw((prev) => ({ ...prev, [p]: e.target.value }))
                          }
                          className="w-28 min-h-[40px] rounded-xl bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/55 px-3 text-right text-sm font-tabular text-[var(--md-on-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)]"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {identity && (
                <label className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/40 p-4 cursor-pointer">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--md-on-surface)]">
                      Descontar mi parte de mi presupuesto personal
                    </p>
                    <p className="text-xs text-[var(--md-on-surface-variant)]">
                      Se añadirá automáticamente la parte de {identity} a tus gastos variables
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={deductPersonal}
                    onChange={(e) => setDeductPersonal(e.target.checked)}
                    className="h-5 w-5 accent-[var(--md-secondary)] shrink-0"
                  />
                </label>
              )}

              {expError && (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-error)]">
                  <IconAlertTriangle width={14} height={14} className="w-3.5 h-3.5 shrink-0" />
                  {expError}
                </p>
              )}

              <button
                type="submit"
                disabled={savingExp}
                className="w-full min-h-[48px] rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] font-semibold text-sm md-transition hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
              >
                {savingExp ? 'Guardando...' : 'Guardar gasto compartido'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

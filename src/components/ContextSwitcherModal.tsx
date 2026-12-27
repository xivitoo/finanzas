import type { SavedGroupLink } from '../types/budget';
import { formatShortDateES } from '../utils/budgetMath';
import { BackToSuiteLink } from './BackToSuiteLink';
import {
  IconCheck,
  IconClose,
  IconPlus,
  IconTrendingUp,
  IconUsers,
  IconWallet,
} from './Icons';

interface ContextSwitcherModalProps {
  open: boolean;
  activeGroupId: string | null;
  activeView: 'personal' | 'bolsa' | 'group';
  savedGroups: SavedGroupLink[];
  onClose: () => void;
  onSelectPersonal: () => void;
  onSelectBolsa: () => void;
  onSelectGroup: (uuid: string) => void;
  onOpenNewGroup: () => void;
}

export function ContextSwitcherModal({
  open,
  activeGroupId,
  activeView,
  savedGroups,
  onClose,
  onSelectPersonal,
  onSelectBolsa,
  onSelectGroup,
  onOpenNewGroup,
}: ContextSwitcherModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--md-scrim)] backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cambiar de vista"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-[85dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container-low)] border-t sm:border border-[var(--md-outline-variant)]/50 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-5 sm:px-6 py-4 border-b border-[var(--md-outline-variant)]/35 shrink-0">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-[var(--md-on-surface-variant)] truncate">
              Finanzas by XivIoT
            </p>
            <h2 className="text-base sm:text-lg font-semibold text-[var(--md-on-surface)] leading-tight truncate">
              Seleccionar espacio
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <BackToSuiteLink />
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]"
              aria-label="Cerrar"
            >
              <IconClose width={20} height={20} className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="native-scroll overflow-y-auto p-4 space-y-3 pb-safe">
          <button
            type="button"
            onClick={() => {
              onSelectPersonal();
              onClose();
            }}
            className={`w-full min-h-[62px] px-4 rounded-2xl flex items-center justify-between gap-3 md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
              activeView === 'personal'
                ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                : 'bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/45 text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
            }`}
          >
            <div className="flex items-center gap-3">
              <IconWallet width={20} height={20} className="w-5 h-5 shrink-0" />
              <div className="text-left">
                <p className="text-sm font-semibold">Presupuesto Personal</p>
                <p
                  className={`text-xs ${
                    activeView === 'personal'
                      ? 'text-[var(--md-on-secondary-container)]/80'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  Hoy · Semana · Mes (local en dispositivo)
                </p>
              </div>
            </div>
            {activeView === 'personal' && <IconCheck width={20} height={20} className="w-5 h-5 shrink-0" />}
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectBolsa();
              onClose();
            }}
            className={`w-full min-h-[62px] px-4 rounded-2xl flex items-center justify-between gap-3 md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
              activeView === 'bolsa'
                ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                : 'bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/45 text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
            }`}
          >
            <div className="flex items-center gap-3">
              <IconTrendingUp width={20} height={20} className="w-5 h-5 shrink-0" />
              <div className="text-left">
                <p className="text-sm font-semibold">Bolsa en tiempo real</p>
                <p
                  className={`text-xs ${
                    activeView === 'bolsa'
                      ? 'text-[var(--md-on-secondary-container)]/80'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  Gráfico en vivo, inversiones y comisiones
                </p>
              </div>
            </div>
            {activeView === 'bolsa' && <IconCheck width={20} height={20} className="w-5 h-5 shrink-0" />}
          </button>

          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between px-2">
              <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                Grupos de cuentas claras
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNewGroup();
                }}
                className="min-h-[40px] px-3.5 rounded-full text-xs font-semibold text-[var(--md-secondary)] hover:bg-[var(--md-surface-container-high)] flex items-center gap-1"
              >
                <IconPlus width={16} height={16} className="w-4 h-4" />
                Nuevo grupo
              </button>
            </div>

            {savedGroups.length === 0 ? (
              <p className="text-xs text-[var(--md-on-surface-variant)] px-2 py-3">
                Todavía no tienes grupos guardados.
              </p>
            ) : (
              <div className="divide-y divide-[var(--md-outline-variant)]/30 rounded-2xl bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/45 overflow-hidden">
                {savedGroups.map((g) => {
                  const selected = activeGroupId === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        onSelectGroup(g.id);
                        onClose();
                      }}
                      className={`w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left md-transition ${
                        selected
                          ? 'bg-[var(--md-secondary-container)]/55'
                          : 'hover:bg-[var(--md-surface-container)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <IconUsers
                          width={16}
                          height={16}
                          className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                            {g.title}
                          </p>
                          <p className="text-xs text-[var(--md-on-surface-variant)] font-tabular">
                            {formatShortDateES(g.lastVisitedAt.slice(0, 10))}
                          </p>
                        </div>
                      </div>
                      {selected && (
                        <IconCheck
                          width={20}
                          height={20}
                          className="w-5 h-5 text-[var(--md-secondary)] shrink-0"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

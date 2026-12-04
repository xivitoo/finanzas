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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-neutral-950/40 dark:bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cambiar de vista"
    >
      <div className="w-full sm:max-w-md max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-neutral-50/98 dark:bg-[#0f0f0f]/98 backdrop-blur-md border-t sm:border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-5 sm:px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 truncate">
              Finanzas by XivIoT
            </p>
            <h2 className="text-base sm:text-lg font-semibold text-neutral-950 dark:text-neutral-100 leading-tight truncate">
              Seleccionar espacio
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <BackToSuiteLink />
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
              aria-label="Cerrar"
            >
              <IconClose className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="native-scroll p-4 space-y-3 pb-safe">
          <button
            type="button"
            onClick={() => {
              onSelectPersonal();
              onClose();
            }}
            className={`w-full min-h-[60px] px-4 rounded-2xl flex items-center justify-between gap-3 transition active:scale-[0.98] ${
              activeView === 'personal'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800'
            }`}
          >
            <div className="flex items-center gap-3">
              <IconWallet className="w-5 h-5 shrink-0" />
              <div className="text-left">
                <p className="text-sm font-semibold">Presupuesto Personal</p>
                <p
                  className={`text-xs ${
                    activeView === 'personal'
                      ? 'text-neutral-300 dark:text-neutral-600'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  Hoy · Semana · Mes (local en dispositivo)
                </p>
              </div>
            </div>
            {activeView === 'personal' && <IconCheck className="w-5 h-5 shrink-0" />}
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectBolsa();
              onClose();
            }}
            className={`w-full min-h-[60px] px-4 rounded-2xl flex items-center justify-between gap-3 transition active:scale-[0.98] ${
              activeView === 'bolsa'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800'
            }`}
          >
            <div className="flex items-center gap-3">
              <IconTrendingUp className="w-5 h-5 shrink-0" />
              <div className="text-left">
                <p className="text-sm font-semibold">Bolsa en tiempo real</p>
                <p
                  className={`text-xs ${
                    activeView === 'bolsa'
                      ? 'text-neutral-300 dark:text-neutral-600'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  Gráfico en vivo, inversiones y comisiones
                </p>
              </div>
            </div>
            {activeView === 'bolsa' && <IconCheck className="w-5 h-5 shrink-0" />}
          </button>

          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between px-2">
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                Grupos de cuentas claras
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNewGroup();
                }}
                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-neutral-950 dark:text-white hover:bg-neutral-200/70 dark:hover:bg-neutral-800 flex items-center gap-1"
              >
                <IconPlus className="w-4 h-4" />
                Nuevo grupo
              </button>
            </div>

            {savedGroups.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 px-2 py-3">
                Todavía no tienes grupos guardados.
              </p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800 rounded-2xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 overflow-hidden">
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
                      className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-neutral-50 dark:hover:bg-[#1c1c1c] transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <IconUsers className="w-4 h-4 text-neutral-500 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 truncate">
                            {g.title}
                          </p>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400 font-tabular">
                            {formatShortDateES(g.lastVisitedAt.slice(0, 10))}
                          </p>
                        </div>
                      </div>
                      {selected && (
                        <IconCheck className="w-5 h-5 text-neutral-950 dark:text-white shrink-0" />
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

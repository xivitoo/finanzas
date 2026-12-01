import { IconClose } from './Icons';

interface IOSInstallModalProps {
  open: boolean;
  onClose: () => void;
}

export function IOSInstallModal({ open, onClose }: IOSInstallModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-neutral-950/40 dark:bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Instalar en iPhone o iPad"
    >
      <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-neutral-50/98 dark:bg-[#0f0f0f]/98 backdrop-blur-md border-t sm:border border-neutral-200 dark:border-neutral-800 shadow-2xl p-6 pb-safe space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              Finanzas by XivIoT
            </p>
            <h2 className="text-base font-semibold text-neutral-950 dark:text-neutral-100 leading-tight">
              Instalar en iPhone / iPad
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
            aria-label="Cerrar"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>

        <ol className="space-y-3 text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed list-decimal list-inside">
          <li>
            Pulsa el botón <strong>Compartir</strong> en la barra de Safari.
          </li>
          <li>
            Desliza hacia abajo y toca <strong>Añadir a la pantalla de inicio</strong>.
          </li>
          <li>
            Abre <strong>Finanzas by XivIoT</strong> desde tu pantalla de inicio para mantener tus datos locales en IndexedDB protegidos frente al borrado automático de 7 días de Safari.
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-semibold transition active:scale-[0.98]"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}

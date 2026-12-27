import { IconClose } from './Icons';

interface IOSInstallModalProps {
  open: boolean;
  onClose: () => void;
}

export function IOSInstallModal({ open, onClose }: IOSInstallModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--md-scrim)] backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Instalar en iPhone o iPad"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container-low)] border-t sm:border border-[var(--md-outline-variant)]/50 shadow-xl p-6 pb-safe space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-[var(--md-on-surface-variant)]">
              Finanzas by XivIoT
            </p>
            <h2 className="text-base font-semibold text-[var(--md-on-surface)] leading-tight">
              Instalar en iPhone / iPad
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]"
            aria-label="Cerrar"
          >
            <IconClose width={20} height={20} className="w-5 h-5" />
          </button>
        </div>

        <ol className="space-y-3 text-sm text-[var(--md-on-surface-variant)] leading-relaxed list-decimal list-inside">
          <li>
            Pulsa el botón <strong className="text-[var(--md-on-surface)]">Compartir</strong> en la barra de Safari.
          </li>
          <li>
            Desliza hacia abajo y toca{' '}
            <strong className="text-[var(--md-on-surface)]">Añadir a la pantalla de inicio</strong>.
          </li>
          <li>
            Abre <strong className="text-[var(--md-on-surface)]">Finanzas by XivIoT</strong> desde tu pantalla de inicio para mantener tus datos locales en IndexedDB protegidos frente al borrado automático de 7 días de Safari.
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] text-sm font-semibold md-transition hover:opacity-90 active:scale-[0.98]"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}

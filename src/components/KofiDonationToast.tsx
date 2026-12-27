import { useCallback, useEffect, useRef, useState } from 'react';
import { IconClose, IconCoffee } from './Icons';

export const KOFI_DONATION_URL = 'https://ko-fi.com/U1D02BMLEE';

const INITIAL_DELAY_MS = 120_000; // 2 minutos tras abrir la aplicación
const REPEAT_DELAY_MS = 600_000; // 10 minutos tras cerrar o interactuar

interface KofiDonationToastProps {
  hasFabVisible?: boolean;
  sidebarVisible?: boolean;
}

export function KofiDonationToast({
  hasFabVisible = true,
  sidebarVisible = true,
}: KofiDonationToastProps) {
  const [visible, setVisible] = useState(false);
  const nextShowAtRef = useRef<number>(Date.now() + INITIAL_DELAY_MS);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleRef = useRef(false);

  const clearScheduledTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const scheduleCheck = useCallback(() => {
    clearScheduledTimer();
    if (visibleRef.current) return;

    const remaining = nextShowAtRef.current - Date.now();
    if (remaining <= 0) {
      visibleRef.current = true;
      setVisible(true);
      return;
    }

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (Date.now() >= nextShowAtRef.current) {
        visibleRef.current = true;
        setVisible(true);
      } else {
        scheduleCheck();
      }
    }, remaining);
  }, [clearScheduledTimer]);

  const dismissAndReschedule = useCallback(() => {
    visibleRef.current = false;
    setVisible(false);
    nextShowAtRef.current = Date.now() + REPEAT_DELAY_MS;
    scheduleCheck();
  }, [scheduleCheck]);

  useEffect(() => {
    scheduleCheck();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !visibleRef.current) {
        scheduleCheck();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearScheduledTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [scheduleCheck, clearScheduledTimer]);

  if (!visible) return null;

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="Apoyar a Finanzas by XivIoT"
      className={`fixed z-40 left-4 right-4 sm:left-auto sm:right-6 sm:w-[376px] lg:right-auto lg:bottom-6 ${
        sidebarVisible ? 'lg:left-[448px] xl:left-[476px]' : 'lg:left-[112px]'
      } ${
        hasFabVisible
          ? 'bottom-[calc(198px+env(safe-area-inset-bottom,0px))]'
          : 'bottom-[calc(88px+env(safe-area-inset-bottom,0px))]'
      }`}
    >
      <div className="rounded-[28px] bg-[var(--md-surface-container-low)]/96 backdrop-blur-md border border-[var(--md-outline-variant)]/55 shadow-lg p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-10 w-10 rounded-2xl bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] flex items-center justify-center shrink-0">
              <IconCoffee width={20} height={20} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--md-on-surface)]">
                Apoya Finanzas by XivIoT
              </p>
              <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed mt-0.5">
                Si te ayuda a organizar tus gastos sin cuentas ni anuncios, puedes invitar a un café al proyecto.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissAndReschedule}
            className="min-h-[44px] min-w-[44px] -mr-1.5 -mt-1.5 flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] shrink-0"
            aria-label="Cerrar notificación"
          >
            <IconClose width={16} height={16} className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={KOFI_DONATION_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={dismissAndReschedule}
            className="flex-1 min-h-[44px] px-4 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] hover:opacity-90 text-xs font-semibold flex items-center justify-center gap-2 md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          >
            <IconCoffee width={16} height={16} className="w-4 h-4 shrink-0" />
            <span>Donación</span>
          </a>

          <button
            type="button"
            onClick={dismissAndReschedule}
            className="min-h-[44px] px-4 rounded-full bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/45 text-xs font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          >
            Ahora no
          </button>
        </div>
      </div>
    </aside>
  );
}

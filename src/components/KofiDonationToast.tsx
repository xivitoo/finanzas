import { useCallback, useEffect, useRef, useState } from 'react';
import { IconClose, IconCoffee } from './Icons';

export const KOFI_DONATION_URL = 'https://ko-fi.com/U1D02BMLEE';

const INITIAL_DELAY_MS = 120_000; // 2 minutos tras abrir la aplicación
const REPEAT_DELAY_MS = 600_000; // 10 minutos tras cerrar o interactuar

interface KofiDonationToastProps {
  hasFabVisible?: boolean;
}

export function KofiDonationToast({ hasFabVisible = true }: KofiDonationToastProps) {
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
      className={`fixed z-40 left-4 right-4 sm:left-auto sm:right-6 sm:w-[376px] lg:right-auto lg:left-[434px] lg:bottom-6 ${
        hasFabVisible
          ? 'bottom-[calc(196px+env(safe-area-inset-bottom,0px))]'
          : 'bottom-[calc(132px+env(safe-area-inset-bottom,0px))]'
      }`}
    >
      <div className="rounded-3xl bg-white/95 dark:bg-[#171717]/95 backdrop-blur-xl border border-neutral-200 dark:border-neutral-800 shadow-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-10 w-10 rounded-2xl bg-neutral-100 dark:bg-[#222222] border border-neutral-200 dark:border-neutral-800 flex items-center justify-center shrink-0 text-neutral-900 dark:text-white">
              <IconCoffee className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-neutral-950 dark:text-white">
                Apoya Finanzas by XivIoT
              </p>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed mt-0.5">
                Si te ayuda a organizar tus gastos sin cuentas ni anuncios, puedes invitar a un café al proyecto.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissAndReschedule}
            className="min-h-[44px] min-w-[44px] -mr-1.5 -mt-1.5 flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition shrink-0"
            aria-label="Cerrar notificación"
          >
            <IconClose className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={KOFI_DONATION_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={dismissAndReschedule}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 text-xs font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98]"
          >
            <IconCoffee className="w-4 h-4 shrink-0" />
            <span>Donación</span>
          </a>

          <button
            type="button"
            onClick={dismissAndReschedule}
            className="min-h-[44px] px-4 rounded-xl bg-neutral-100 dark:bg-[#1c1c1c] border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800 transition active:scale-[0.98]"
          >
            Ahora no
          </button>
        </div>
      </div>
    </aside>
  );
}

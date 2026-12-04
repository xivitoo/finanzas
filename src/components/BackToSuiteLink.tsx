import { IconArrowLeft } from './Icons';

export const SUITE_HOME_URL = 'https://xivitoo.github.io/';

interface BackToSuiteLinkProps {
  compact?: boolean;
  className?: string;
}

export function BackToSuiteLink({ compact = false, className = '' }: BackToSuiteLinkProps) {
  return (
    <a
      href={SUITE_HOME_URL}
      aria-label="Volver a la Suite"
      title="Volver a la Suite"
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700 text-xs font-semibold whitespace-nowrap shrink-0 transition active:scale-[0.98] ${
        compact ? 'min-h-[38px] px-2.5' : 'min-h-[44px] px-3'
      } ${className}`}
    >
      <IconArrowLeft className="w-3.5 h-3.5 shrink-0" />
      <span>Volver a la Suite</span>
    </a>
  );
}

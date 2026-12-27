import { IconArrowLeft } from './Icons';

export const SUITE_HOME_URL = 'https://xiviot.com/';

interface BackToSuiteLinkProps {
  compact?: boolean;
  iconOnly?: boolean;
  className?: string;
}

export function BackToSuiteLink({
  compact = false,
  iconOnly = false,
  className = '',
}: BackToSuiteLinkProps) {
  if (iconOnly) {
    return (
      <a
        href={SUITE_HOME_URL}
        aria-label="Volver a la Suite"
        title="Volver a la Suite"
        className={`h-11 w-11 inline-flex items-center justify-center rounded-full border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] md-transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] shrink-0 ${className}`}
      >
        <IconArrowLeft width={18} height={18} className="w-[18px] h-[18px] shrink-0" />
      </a>
    );
  }

  return (
    <a
      href={SUITE_HOME_URL}
      aria-label="Volver a la Suite"
      title="Volver a la Suite"
      className={`inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] text-xs font-semibold whitespace-nowrap shrink-0 md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
        compact ? 'min-h-[38px] px-3' : 'min-h-[44px] px-3.5'
      } ${className}`}
    >
      <IconArrowLeft width={14} height={14} className="w-3.5 h-3.5 shrink-0" />
      <span>Volver a la Suite</span>
    </a>
  );
}

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { IconAlertTriangle } from './Icons';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Ha ocurrido un error inesperado.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="h-[100dvh] w-full flex items-center justify-center bg-[var(--md-surface)] p-6">
          <div className="max-w-md w-full rounded-[28px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 p-7 space-y-4 text-center">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-[var(--md-error-container)] text-[var(--md-on-error-container)] flex items-center justify-center">
              <IconAlertTriangle width={22} height={22} className="w-[22px] h-[22px]" />
            </div>
            <h2 className="text-lg font-semibold text-[var(--md-on-surface)]">
              Algo salió mal
            </h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] break-words leading-relaxed">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-6 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] hover:opacity-90 text-sm font-semibold md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

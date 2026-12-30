import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  showDetails: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    showDetails: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[OrbitGuard 3D] Uncaught render error:', error, info.componentStack);
  }

  private handleReload = (): void => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleResetOverview = (): void => {
    if (typeof window !== 'undefined') {
      window.location.hash = '#/team';
    }
    this.setState({
      hasError: false,
      errorMessage: '',
      showDetails: false,
    });
  };

  private handleToggleDetails = (): void => {
    this.setState((prev) => ({ showDetails: !prev.showDetails }));
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        className="min-h-screen w-full flex items-center justify-center p-6"
        style={{
          background:
            'radial-gradient(circle at 18% 20%, rgba(0, 82, 255, 0.22), transparent 45%), radial-gradient(circle at 82% 80%, rgba(255, 0, 85, 0.18), transparent 45%), var(--bg)',
          color: 'var(--ink)',
        }}
      >
        <div
          role="alert"
          data-ui-panel
          className="og-page-enter w-full max-w-md rounded-2xl border p-6 sm:p-7 shadow-2xl backdrop-blur-xl"
          style={{
            backgroundColor: 'var(--panel-solid)',
            borderColor: 'var(--line-soft)',
            boxShadow:
              '0 24px 64px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(122, 0, 184, 0.22), 0 0 40px rgba(0, 82, 255, 0.12)',
          }}
        >
          <div className="flex items-start gap-3.5">
            <div
              className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
              style={{
                background: 'var(--accent-grad-soft)',
                borderColor: 'rgba(255, 0, 85, 0.42)',
                color: '#ff4d82',
              }}
            >
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p
                className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.18em]"
                style={{ color: 'var(--dim)' }}
              >
                OrbitGuard 3D Recovery
              </p>
              <h1 className="mt-1 text-xl font-semibold leading-snug" style={{ color: 'var(--ink)' }}>
                Display interrupted
              </h1>
              <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--dim)' }}>
                The 3D mission interface encountered an unexpected error and paused rendering to
                avoid a blank screen. You can reload the page or return to the team overview.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-transform duration-200 hover:scale-[1.01] active:scale-[0.98] cursor-pointer"
              style={{
                background: 'var(--accent-grad)',
                boxShadow: '0 8px 24px rgba(122, 0, 184, 0.35)',
              }}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reload Page
            </button>
            <button
              type="button"
              onClick={this.handleResetOverview}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors duration-200 hover:bg-white/5 cursor-pointer"
              style={{
                borderColor: 'var(--line-soft)',
                color: 'var(--ink)',
              }}
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              Return to Overview
            </button>
          </div>

          <div className="mt-5 border-t pt-3.5" style={{ borderColor: 'rgba(122, 0, 184, 0.24)' }}>
            <button
              type="button"
              onClick={this.handleToggleDetails}
              className="font-mono-num text-[11px] uppercase tracking-[0.12em] transition-opacity hover:opacity-100 opacity-75 cursor-pointer"
              style={{ color: 'var(--dim)' }}
              aria-expanded={this.state.showDetails}
            >
              {this.state.showDetails ? 'Hide technical details' : 'Show technical details'}
            </button>
            {this.state.showDetails && (
              <pre
                className="font-mono-num mt-2.5 max-h-28 overflow-auto rounded-lg border p-3 text-xs leading-relaxed whitespace-pre-wrap break-words"
                style={{
                  backgroundColor: 'var(--well)',
                  borderColor: 'rgba(122, 0, 184, 0.26)',
                  color: '#ff9ebb',
                }}
              >
                {this.state.errorMessage}
              </pre>
            )}
          </div>
        </div>
      </div>
    );
  }
}

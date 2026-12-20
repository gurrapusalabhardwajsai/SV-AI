import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected display error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SV AI render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen w-full items-center justify-center bg-[#09090b] p-6 text-[#f7f4ec]">
          <div className="w-full max-w-md rounded-2xl border border-[#d4af37]/30 bg-[#15151a] p-6 text-center shadow-2xl">
            <h1 className="font-[var(--font-display)] text-xl font-semibold tracking-wide text-[#d4af37]">
              SV AI
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#b4b0a5]">
              Something interrupted the screen while loading. Tap reload to start fresh.
            </p>
            {this.state.message && (
              <p className="mt-3 break-words rounded-xl border border-[#d4af37]/15 bg-[#0c0c0f] px-3 py-2 text-xs text-[#f87171]">
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 cursor-pointer rounded-xl bg-[#d4af37] px-5 py-2.5 text-sm font-semibold text-[#0b0b0c] hover:bg-[#e5c65c]"
            >
              Reload SV AI
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

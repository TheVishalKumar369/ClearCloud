import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('MyClearCloud ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#f7f2e8] p-6 text-stone-900 dark:bg-[#050505] dark:text-stone-100">
          <div className="max-w-md rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-6 shadow-xl dark:border-[#2a221b] dark:bg-[#0e0d0c]">
            <h1 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
              MyClearCloud paused to protect your workspace
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
              A cloud sync or rendering issue occurred. Your local canvas data is safe.
            </p>
            <p className="mt-3 max-h-28 overflow-y-auto rounded-lg border border-[#e4dac5] bg-[#f5efe3] p-2.5 font-mono text-[11px] text-stone-700 break-words dark:border-[#26211c] dark:bg-[#141210] dark:text-stone-300">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="glow-orange-cta mt-4 inline-flex h-9 items-center rounded-lg bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

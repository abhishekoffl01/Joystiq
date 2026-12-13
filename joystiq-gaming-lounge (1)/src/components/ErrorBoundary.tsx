import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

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
    let friendly = error.message || 'Something went wrong.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        friendly = parsed.error.includes('Quota exceeded')
          ? 'Daily database quota reached. Please try again tomorrow.'
          : parsed.error;
      }
    } catch {
      // Not JSON, keep message as-is
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('JOYSTIQ ErrorBoundary caught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090912] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-white/[0.1] bg-[#121324] p-7 text-center space-y-4">
            <h1 className="text-xl font-bold text-white">Something went wrong</h1>
            <p className="text-xs text-slate-400 break-words leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-gradient-to-r from-[#00D4FF] via-[#6366F1] to-[#E040FB] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              Reload JOYSTIQ
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

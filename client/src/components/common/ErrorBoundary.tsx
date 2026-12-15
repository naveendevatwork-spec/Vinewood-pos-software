import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('VINEWOOD Uncaught Rendering Error:', error, errorInfo);
    this.setState({ error, errorInfo });
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#351017] text-[#FFF5F5] p-6 flex flex-col items-center justify-center font-sans">
          <div className="w-full max-w-2xl bg-[#42141B] border-2 border-[#84353F] rounded-[32px] p-8 shadow-2xl space-y-5 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#84353F] text-white flex items-center justify-center mx-auto shadow-maroon">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <div>
              <h2 className="text-xl font-black text-white tracking-tight">
                VINEWOOD Runtime Diagnostics
              </h2>
              <p className="text-xs text-rose-200/70 mt-1">
                A component encountered an issue during render.
              </p>
            </div>

            <div className="text-left bg-[#24070C] border border-[#521A24] rounded-2xl p-4 font-mono text-xs text-rose-300 overflow-x-auto max-h-48 custom-scroll">
              <div className="font-bold text-rose-200">{this.state.error?.toString()}</div>
              {this.state.errorInfo?.componentStack && (
                <pre className="text-[10px] text-rose-300/60 mt-2 whitespace-pre-wrap">
                  {this.state.errorInfo.componentStack}
                </pre>
              )}
            </div>

            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#84353F] to-[#9C414B] text-white text-xs font-bold hover:brightness-110 shadow-maroon transition-all inline-flex items-center space-x-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reload Application</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

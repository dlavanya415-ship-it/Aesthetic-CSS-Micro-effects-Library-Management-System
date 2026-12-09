import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { DiagnosticLogger, diagnosticLogger } from '../core/errorLogger';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scopeName?: string;
  logger?: DiagnosticLogger;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorCode: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      errorCode: 'UI_RENDER_BOUNDARY',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering exception occurred.',
      errorCode: 'UI_RENDER_BOUNDARY',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const logger = this.props.logger ?? diagnosticLogger;
    logger.error(
      'UI_RENDER_BOUNDARY',
      `Render boundary caught exception in ${this.props.scopeName || 'Workspace'}.`,
      {
        scope: this.props.scopeName || 'Workspace',
        componentStack: info?.componentStack?.slice(0, 400) ?? '',
      },
      error
    );
  }

  handleRecover = (): void => {
    this.setState({
      hasError: false,
      errorMessage: '',
      errorCode: 'UI_RENDER_BOUNDARY',
    });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-white p-6 text-slate-900"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-red-700">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Component Fault Isolated</span>
                <span className="font-mono text-xs text-slate-500">· {this.state.errorCode}</span>
              </div>
              <p className="text-sm text-slate-700">{this.state.errorMessage}</p>
              <p className="text-xs text-slate-500">
                Full diagnostic context and stack cause were safely recorded to the diagnostic log.
              </p>
            </div>
            <button
              type="button"
              data-micro-press
              onClick={this.handleRecover}
              className="inline-flex shrink-0 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-900 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Recover Section</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

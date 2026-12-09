import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { ToastItem, ToastVariant, toastManager } from '../core/toastManager';

interface ToastViewportProps {
  toasts: readonly ToastItem[];
}

const VARIANT_META: Record<
  ToastVariant,
  {
    label: string;
    containerClass: string;
    iconClass: string;
    barClass: string;
    Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  }
> = {
  info: {
    label: 'Info',
    containerClass: 'border-blue-200 bg-white text-slate-900',
    iconClass: 'text-blue-700',
    barClass: 'bg-blue-700',
    Icon: Info,
  },
  success: {
    label: 'Success',
    containerClass: 'border-emerald-200 bg-white text-slate-900',
    iconClass: 'text-emerald-700',
    barClass: 'bg-emerald-600',
    Icon: CheckCircle2,
  },
  warning: {
    label: 'Warning',
    containerClass: 'border-amber-200 bg-white text-slate-900',
    iconClass: 'text-amber-700',
    barClass: 'bg-amber-600',
    Icon: AlertTriangle,
  },
  error: {
    label: 'Error',
    containerClass: 'border-red-200 bg-white text-slate-900',
    iconClass: 'text-red-700',
    barClass: 'bg-red-600',
    Icon: AlertCircle,
  },
};

export const ToastViewport: React.FC<ToastViewportProps> = ({ toasts }) => {
  return (
    <aside
      aria-label="Notifications"
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2.5 sm:right-6 sm:bottom-6"
    >
      {toasts.map((toast) => {
        const meta = VARIANT_META[toast.variant];
        const Icon = meta.Icon;

        return (
          <div
            key={toast.id}
            role={toast.variant === 'error' || toast.variant === 'warning' ? 'alert' : 'status'}
            data-toast-state={toast.state}
            onMouseEnter={() => toastManager.pauseTimer(toast.id)}
            onMouseLeave={() => toastManager.resumeTimer(toast.id)}
            style={{ '--toast-duration': `${toast.durationMs}ms` } as React.CSSProperties}
            className={`toast-panel pointer-events-auto relative overflow-hidden rounded-lg border shadow-lg ${meta.containerClass}`}
          >
            <div className="flex items-start gap-3 p-4">
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${meta.iconClass}`} aria-hidden={true} />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <span className={meta.iconClass}>{meta.label}</span>
                  {toast.code ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate font-mono text-[11px] text-slate-500">
                        {toast.code}
                      </span>
                    </>
                  ) : null}
                </div>
                <p className="text-sm font-semibold leading-snug text-slate-900">{toast.title}</p>
                {toast.message ? (
                  <p className="text-xs leading-relaxed text-slate-600">{toast.message}</p>
                ) : null}
              </div>
              <button
                type="button"
                data-micro-press
                aria-label={`Dismiss ${meta.label} notification`}
                onClick={() => toastManager.dismiss(toast.id)}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            {toast.durationMs > 0 ? (
              <div className="h-0.5 w-full bg-slate-100" aria-hidden="true">
                <div className={`toast-progress-bar h-full w-full ${meta.barClass}`} />
              </div>
            ) : null}
          </div>
        );
      })}
    </aside>
  );
};

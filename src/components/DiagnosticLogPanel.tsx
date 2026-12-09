import React, { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, Info, Trash2 } from 'lucide-react';
import { DiagnosticLogEntry, LogLevel } from '../core/errorLogger';

interface DiagnosticLogPanelProps {
  entries: readonly DiagnosticLogEntry[];
  onClear: () => void;
}

type LevelFilter = 'all' | LogLevel;

const LEVEL_STYLES: Record<
  LogLevel,
  {
    label: string;
    textClass: string;
    Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  }
> = {
  error: {
    label: 'Error',
    textClass: 'text-red-700',
    Icon: AlertCircle,
  },
  warn: {
    label: 'Warning',
    textClass: 'text-amber-700',
    Icon: AlertTriangle,
  },
  info: {
    label: 'Info',
    textClass: 'text-blue-700',
    Icon: Info,
  },
};

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toISOString().slice(11, 23);
  } catch {
    return iso;
  }
}

export const DiagnosticLogPanel: React.FC<DiagnosticLogPanelProps> = ({
  entries,
  onClear,
}) => {
  const [filter, setFilter] = useState<LevelFilter>('all');

  const counts = useMemo(() => {
    let errors = 0;
    let warns = 0;
    let info = 0;
    for (const item of entries) {
      if (item.level === 'error') errors += 1;
      else if (item.level === 'warn') warns += 1;
      else info += 1;
    }
    return { total: entries.length, errors, warns, info };
  }, [entries]);

  const visibleEntries = useMemo(() => {
    if (filter === 'all') return entries;
    return entries.filter((item) => item.level === filter);
  }, [entries, filter]);

  return (
    <section
      id="diagnostics"
      aria-labelledby="diagnostics-heading"
      className="rounded-lg border border-slate-200 bg-white"
    >
      <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="diagnostics-heading" className="text-lg font-semibold text-slate-900">
            Diagnostic Event Log
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Structured non-crashing capture of validation rejections, circulation faults, and runtime boundaries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Filter log severity"
            className="flex items-center gap-1 rounded-md bg-slate-100 p-1"
          >
            {(
              [
                { id: 'all', label: `All (${counts.total})` },
                { id: 'error', label: `Errors (${counts.errors})` },
                { id: 'warn', label: `Warnings (${counts.warns})` },
                { id: 'info', label: `Info (${counts.info})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-micro-press
                onClick={() => setFilter(tab.id)}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            data-micro-press
            disabled={entries.length === 0}
            onClick={onClear}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Log</span>
          </button>
        </div>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">No diagnostic records in view</p>
          <p className="mt-1 text-xs text-slate-500">
            Trigger catalog actions or run an edge-case probe above to inspect structured entries.
          </p>
        </div>
      ) : (
        <div className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
          {visibleEntries.map((entry) => {
            const meta = LEVEL_STYLES[entry.level];
            const Icon = meta.Icon;
            const hasContext = Object.keys(entry.context).length > 0;

            return (
              <div
                key={entry.id}
                className="grid grid-cols-1 gap-2 px-5 py-3.5 text-xs hover:bg-slate-50/70 lg:grid-cols-[120px_180px_1fr]"
              >
                <div className="flex items-center gap-2 font-mono tabular-nums text-slate-500">
                  <span>{formatTime(entry.timestamp)}</span>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`inline-flex items-center gap-1 font-medium ${meta.textClass}`}>
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                    <span>{meta.label}</span>
                  </span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="truncate font-mono text-[11px] font-medium text-slate-700">
                    {entry.code}
                  </span>
                </div>

                <div className="min-w-0 space-y-1.5">
                  <p className="text-slate-900">{entry.message}</p>
                  {hasContext ? (
                    <pre className="overflow-x-auto rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-600">
                      {JSON.stringify(entry.context)}
                    </pre>
                  ) : null}
                  {entry.cause ? (
                    <p className="font-mono text-[11px] text-red-700">
                      Cause ({entry.cause.type}
                      {entry.cause.name ? `/${entry.cause.name}` : ''}): {entry.cause.message}
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

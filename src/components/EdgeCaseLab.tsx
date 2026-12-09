import React, { useState } from 'react';
import { Beaker, ShieldAlert, Zap } from 'lucide-react';
import { DiagnosticLogger } from '../core/errorLogger';
import { LibraryCatalogService } from '../core/libraryCatalog';
import { ToastManager, ToastVariant } from '../core/toastManager';
import { ValidationIssue } from '../core/validation';
import { ErrorBoundary } from './ErrorBoundary';

interface EdgeCaseLabProps {
  catalog: LibraryCatalogService;
  logger: DiagnosticLogger;
  toasts: ToastManager;
  onCatalogMutated: () => void;
}

interface ProbeSummary {
  probeName: string;
  code: string;
  outcome: string;
  issues: ValidationIssue[];
}

const CrashProbeChild: React.FC<{ shouldCrash: boolean }> = ({ shouldCrash }) => {
  if (shouldCrash) {
    throw new Error('Simulated render exception triggered from Edge-Case Lab.');
  }
  return (
    <p className="text-xs text-slate-600">
      Render guard healthy. Activate the boundary probe to test isolated component recovery without crashing the catalog.
    </p>
  );
};

export const EdgeCaseLab: React.FC<EdgeCaseLabProps> = ({
  catalog,
  logger,
  toasts,
  onCatalogMutated,
}) => {
  const [lastProbe, setLastProbe] = useState<ProbeSummary | null>(null);
  const [crashChild, setCrashChild] = useState(false);

  const runBookEdgeCase = (probeName: string, payload: unknown) => {
    const result = catalog.addBook(payload);
    onCatalogMutated();

    if (result.ok) {
      setLastProbe({
        probeName,
        code: result.code,
        outcome: result.message,
        issues: [],
      });
      toasts.push({
        variant: 'success',
        title: probeName,
        message: result.message,
        code: result.code,
      });
      return;
    }

    setLastProbe({
      probeName,
      code: result.code,
      outcome: result.message,
      issues: result.issues ?? [],
    });

    toasts.push({
      variant: 'warning',
      title: `Blocked: ${probeName}`,
      message: result.message,
      code: result.code,
    });
  };

  const runMalformedJsonProbe = () => {
    const result = catalog.importCatalogJson('{"title": "Unclosed", "copies": [1, 2');
    setLastProbe({
      probeName: 'Malformed JSON Import',
      code: result.code,
      outcome: result.message,
      issues: [],
    });
    toasts.push({
      variant: 'error',
      title: 'JSON Import Rejected Safely',
      message: result.message,
      code: result.code,
    });
  };

  const runCircularLoggerProbe = () => {
    const circular: Record<string, unknown> = { module: 'EdgeCaseLab' };
    circular.self = circular;
    const entry = logger.error(
      'SYS_CIRCULAR_CAUSE',
      'Recorded an object containing circular references without throwing.',
      { nested: circular, bigNumber: BigInt(9007199254740991) },
      circular
    );
    setLastProbe({
      probeName: 'Circular Reference Serialization',
      code: entry?.code ?? 'SYS_CIRCULAR_CAUSE',
      outcome: 'Circular reference safely serialized as [Circular] in diagnostic log.',
      issues: [],
    });
    toasts.push({
      variant: 'info',
      title: 'Circular Payload Logged',
      message: 'DiagnosticLogger handled circular references and BigInt without throwing.',
      code: 'SYS_CIRCULAR_CAUSE',
    });
  };

  const runHostileGetterProbe = () => {
    const hostilePayload = {};
    Object.defineProperty(hostilePayload, 'title', {
      enumerable: true,
      get() {
        throw new Error('Hostile property getter threw');
      },
    });
    runBookEdgeCase('Hostile Throwing Getter', hostilePayload);
  };

  const triggerToastPreview = (variant: ToastVariant) => {
    const messages: Record<ToastVariant, { title: string; message: string; code: string }> = {
      info: {
        title: 'Catalog Index Ready',
        message: 'All archival shelf codes and ISBN indexes are synchronized.',
        code: 'UI_TOAST_INFO',
      },
      success: {
        title: 'Volume Verified',
        message: 'Strict type and range invariants passed across all fields.',
        code: 'UI_TOAST_SUCCESS',
      },
      warning: {
        title: 'Validation Guard Active',
        message: 'Oversized or whitespace-only values are intercepted before mutation.',
        code: 'UI_TOAST_WARN',
      },
      error: {
        title: 'Simulated Fault Handled',
        message: 'Non-crashing error boundary logged full diagnostic context.',
        code: 'UI_TOAST_ERROR',
      },
    };
    const item = messages[variant];
    toasts.push({ variant, ...item });
  };

  return (
    <div className="flex h-full flex-col justify-between rounded-lg border border-slate-200 bg-white p-6">
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Edge-Case & Resilience Lab</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Execute adversarial inputs directly through the validation, catalog, and logging pipeline.
            </p>
          </div>
          <Beaker className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            data-micro-press
            onClick={() =>
              runBookEdgeCase('Empty & Whitespace', {
                title: '   ',
                author: '\t\n ',
                isbn: '',
                publicationYear: 2024,
                totalCopies: 1,
                category: '   ',
              })
            }
            className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            <span>Empty &amp; Whitespace</span>
            <span className="font-mono text-[11px] text-slate-500">"" / "   "</span>
          </button>

          <button
            type="button"
            data-micro-press
            onClick={() =>
              runBookEdgeCase('Very Large Inputs', {
                title: 'X'.repeat(4000),
                author: 'Y'.repeat(1200),
                isbn: '9'.repeat(120),
                publicationYear: 999999,
                totalCopies: 1_000_000_000,
                category: 'Computer Science',
              })
            }
            className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            <span>Very Large Values</span>
            <span className="font-mono text-[11px] text-slate-500">4k chars · 1e9</span>
          </button>

          <button
            type="button"
            data-micro-press
            onClick={() =>
              runBookEdgeCase('Wrong Types', {
                title: true,
                author: ['Array Author'],
                isbn: { code: 123 },
                publicationYear: '2020',
                totalCopies: false,
                category: null,
              })
            }
            className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            <span>Wrong Types</span>
            <span className="font-mono text-[11px] text-slate-500">bool · [] · {}</span>
          </button>

          <button
            type="button"
            data-micro-press
            onClick={() =>
              runBookEdgeCase('NaN & Non-Integer', {
                title: 'Principles of Compiler Design',
                author: 'Alfred Aho',
                isbn: '978-0-201-00022-1',
                publicationYear: 1977.5,
                totalCopies: Number.NaN,
                category: 'Computer Science',
              })
            }
            className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            <span>NaN &amp; Non-Integer</span>
            <span className="font-mono text-[11px] text-slate-500">NaN · 1977.5</span>
          </button>

          <button
            type="button"
            data-micro-press
            onClick={runMalformedJsonProbe}
            className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            <span>Malformed JSON Import</span>
            <span className="font-mono text-[11px] text-slate-500">SyntaxError</span>
          </button>

          <button
            type="button"
            data-micro-press
            onClick={runCircularLoggerProbe}
            className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            <span>Circular &amp; BigInt Log</span>
            <span className="font-mono text-[11px] text-slate-500">[Circular]</span>
          </button>

          <button
            type="button"
            data-micro-press
            onClick={runHostileGetterProbe}
            className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            <span>Hostile Getter Object</span>
            <span className="font-mono text-[11px] text-slate-500">throw()</span>
          </button>

          <button
            type="button"
            data-micro-press
            onClick={() => setCrashChild(true)}
            className="flex items-center justify-between rounded-md border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-left text-xs font-medium text-red-800 hover:bg-red-100/70"
          >
            <span className="inline-flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Test Render Boundary</span>
            </span>
            <span className="font-mono text-[11px] text-red-700">Isolate</span>
          </button>
        </div>

        <ErrorBoundary
          scopeName="Edge-Case Boundary Probe"
          logger={logger}
          onReset={() => setCrashChild(false)}
        >
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3">
            <CrashProbeChild shouldCrash={crashChild} />
          </div>
        </ErrorBoundary>

        {lastProbe ? (
          <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900">{lastProbe.probeName}</span>
              <span className="font-mono text-[11px] font-medium text-slate-600">
                {lastProbe.code}
              </span>
            </div>
            <p className="text-slate-700">{lastProbe.outcome}</p>
            {lastProbe.issues.length > 0 ? (
              <ul className="space-y-1 border-t border-slate-200 pt-2">
                {lastProbe.issues.map((issue, idx) => (
                  <li
                    key={`${issue.code}-${idx}`}
                    className="flex flex-wrap items-baseline justify-between gap-2 text-[11px] text-slate-600"
                  >
                    <span>
                      <span className="font-mono font-medium text-slate-800">{issue.field}</span>:{' '}
                      {issue.message}
                    </span>
                    <span className="font-mono text-slate-400">({issue.receivedType})</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="mt-5 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <Zap className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>Preview Toast Variants</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['info', 'success', 'warning', 'error'] as const).map((variant) => (
              <button
                key={variant}
                type="button"
                data-micro-press
                onClick={() => triggerToastPreview(variant)}
                className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium capitalize text-slate-700 hover:bg-slate-50"
              >
                {variant}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

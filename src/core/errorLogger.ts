export type LogLevel = 'info' | 'warn' | 'error';

export interface SerializedCause {
  type: string;
  name?: string;
  message: string;
  stack?: string;
}

export interface DiagnosticLogEntry {
  id: string;
  sequence: number;
  timestamp: string;
  level: LogLevel;
  code: string;
  message: string;
  context: Record<string, unknown>;
  cause: SerializedCause | null;
}

export type LogListener = (entries: readonly DiagnosticLogEntry[]) => void;

export interface ErrorLoggerOptions {
  maxEntries?: number;
}

const DEFAULT_MAX_ENTRIES = 200;
const MAX_STRING_PREVIEW = 300;

function truncateString(value: string, maxLen = MAX_STRING_PREVIEW): string {
  if (value.length <= maxLen) {
    return value;
  }
  return `${value.slice(0, maxLen)}… [truncated ${value.length - maxLen} chars]`;
}

export function safeSerializeValue(
  input: unknown,
  depth = 0,
  seen = new WeakSet<object>()
): unknown {
  try {
    if (input === null) return null;
    if (input === undefined) return undefined;

    const kind = typeof input;
    if (kind === 'string') return truncateString(input as string);
    if (kind === 'number') {
      const num = input as number;
      if (Number.isNaN(num)) return '[NaN]';
      if (!Number.isFinite(num)) return num > 0 ? '[Infinity]' : '[-Infinity]';
      return num;
    }
    if (kind === 'boolean') return input;
    if (kind === 'bigint') return `[BigInt:${String(input)}]`;
    if (kind === 'symbol') return `[Symbol:${String(input)}]`;
    if (kind === 'function') {
      const fn = input as (...args: unknown[]) => unknown;
      return `[Function:${fn.name || 'anonymous'}]`;
    }

    if (typeof input === 'object') {
      const obj = input as object;
      if (seen.has(obj)) {
        return '[Circular]';
      }
      if (depth >= 3) {
        return Array.isArray(obj) ? `[Array(${obj.length})]` : '[Object]';
      }

      seen.add(obj);

      if (input instanceof Error) {
        return {
          name: input.name,
          message: truncateString(input.message || ''),
        };
      }

      if (Array.isArray(input)) {
        const limit = Math.min(input.length, 20);
        const out: unknown[] = [];
        for (let i = 0; i < limit; i += 1) {
          out.push(safeSerializeValue(input[i], depth + 1, seen));
        }
        if (input.length > limit) {
          out.push(`… +${input.length - limit} more items`);
        }
        return out;
      }

      const record: Record<string, unknown> = {};
      let keys: string[] = [];
      try {
        keys = Object.keys(input as Record<string, unknown>).slice(0, 25);
      } catch {
        return '[UnenumerableObject]';
      }

      for (const key of keys) {
        try {
          const val = (input as Record<string, unknown>)[key];
          record[key] = safeSerializeValue(val, depth + 1, seen);
        } catch (err) {
          record[key] = `[GetterError:${err instanceof Error ? err.message : 'unknown'}]`;
        }
      }
      return record;
    }

    return String(input);
  } catch {
    return '[UnserializableValue]';
  }
}

export function serializeCause(cause: unknown): SerializedCause | null {
  if (cause === undefined || cause === null) {
    return null;
  }
  try {
    if (cause instanceof Error) {
      return {
        type: 'Error',
        name: cause.name || 'Error',
        message: truncateString(cause.message || 'No error message provided'),
        stack: cause.stack ? truncateString(cause.stack, 600) : undefined,
      };
    }
    if (typeof cause === 'object') {
      const serialized = safeSerializeValue(cause);
      return {
        type: Array.isArray(cause) ? 'Array' : 'Object',
        message: JSON.stringify(serialized) ?? '[Object]',
      };
    }
    return {
      type: typeof cause,
      message: truncateString(String(cause)),
    };
  } catch {
    return {
      type: 'unknown',
      message: '[Cause serialization failed safely]',
    };
  }
}

export class DiagnosticLogger {
  private entries: DiagnosticLogEntry[] = [];
  private listeners = new Set<LogListener>();
  private sequence = 0;
  private readonly maxEntries: number;

  constructor(options: ErrorLoggerOptions = {}) {
    const requestedMax = options.maxEntries;
    this.maxEntries =
      typeof requestedMax === 'number' && Number.isInteger(requestedMax) && requestedMax > 0
        ? requestedMax
        : DEFAULT_MAX_ENTRIES;
  }

  public log(
    level: LogLevel,
    code: string,
    message: string,
    context: unknown = {},
    cause: unknown = null
  ): DiagnosticLogEntry | null {
    try {
      this.sequence += 1;
      const safeLevel: LogLevel =
        level === 'info' || level === 'warn' || level === 'error' ? level : 'error';
      const safeCode =
        typeof code === 'string' && code.trim().length > 0
          ? truncateString(code.trim(), 64)
          : 'SYS_UNKNOWN_CODE';
      const safeMessage =
        typeof message === 'string' && message.trim().length > 0
          ? truncateString(message.trim(), 500)
          : 'An unspecified diagnostic event was recorded.';

      const serializedContext = safeSerializeValue(context);
      const contextRecord: Record<string, unknown> =
        serializedContext &&
        typeof serializedContext === 'object' &&
        !Array.isArray(serializedContext)
          ? (serializedContext as Record<string, unknown>)
          : serializedContext !== undefined && serializedContext !== null
            ? { value: serializedContext }
            : {};

      const entry: DiagnosticLogEntry = {
        id: `diag-${this.sequence}-${Date.now().toString(36)}`,
        sequence: this.sequence,
        timestamp: new Date().toISOString(),
        level: safeLevel,
        code: safeCode,
        message: safeMessage,
        context: contextRecord,
        cause: serializeCause(cause),
      };

      this.entries = [entry, ...this.entries].slice(0, this.maxEntries);
      this.notifyListeners();
      return entry;
    } catch {
      // Defensive zero-throw guarantee: logging must never crash the application.
      return null;
    }
  }

  public info(code: string, message: string, context?: unknown): DiagnosticLogEntry | null {
    return this.log('info', code, message, context, null);
  }

  public warn(
    code: string,
    message: string,
    context?: unknown,
    cause?: unknown
  ): DiagnosticLogEntry | null {
    return this.log('warn', code, message, context, cause);
  }

  public error(
    code: string,
    message: string,
    context?: unknown,
    cause?: unknown
  ): DiagnosticLogEntry | null {
    return this.log('error', code, message, context, cause);
  }

  public getEntries(): readonly DiagnosticLogEntry[] {
    return this.entries;
  }

  public clear(): void {
    try {
      this.entries = [];
      this.notifyListeners();
    } catch {
      // Non-crashing safeguard
    }
  }

  public subscribe(listener: LogListener): () => void {
    if (typeof listener !== 'function') {
      return () => undefined;
    }
    this.listeners.add(listener);
    try {
      listener(this.entries);
    } catch {
      // Listener errors must not propagate
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    const snapshot = this.entries;
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // Isolate faulty subscribers
      }
    }
  }
}

export function createErrorLogger(options?: ErrorLoggerOptions): DiagnosticLogger {
  return new DiagnosticLogger(options);
}

export const diagnosticLogger = createErrorLogger();

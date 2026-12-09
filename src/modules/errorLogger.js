const DEFAULT_MAX_ENTRIES = 200;
const MAX_STRING_PREVIEW = 280;

function truncateString(value, maxLen = MAX_STRING_PREVIEW) {
  if (value.length <= maxLen) {
    return value;
  }
  return `${value.slice(0, maxLen)}... [truncated ${value.length - maxLen} chars]`;
}

/**
 * Safely serializes arbitrary runtime values (including circular objects,
 * throwing getters, BigInt, Symbol, NaN, and Infinity) without throwing.
 */
export function safeSerializeValue(input, depth = 0, seen = new WeakSet()) {
  try {
    if (input === null) return null;
    if (input === undefined) return undefined;

    const kind = typeof input;
    if (kind === 'string') return truncateString(input);
    if (kind === 'number') {
      if (Number.isNaN(input)) return '[NaN]';
      if (!Number.isFinite(input)) return input > 0 ? '[Infinity]' : '[-Infinity]';
      return input;
    }
    if (kind === 'boolean') return input;
    if (kind === 'bigint') return `[BigInt:${String(input)}]`;
    if (kind === 'symbol') return `[Symbol:${String(input)}]`;
    if (kind === 'function') {
      return `[Function:${input.name || 'anonymous'}]`;
    }

    if (typeof input === 'object') {
      if (seen.has(input)) {
        return '[Circular]';
      }
      if (depth >= 3) {
        return Array.isArray(input) ? `[Array(${input.length})]` : '[Object]';
      }

      seen.add(input);

      if (input instanceof Error) {
        return {
          name: input.name || 'Error',
          message: truncateString(input.message || ''),
        };
      }

      if (Array.isArray(input)) {
        const limit = Math.min(input.length, 20);
        const result = [];
        for (let i = 0; i < limit; i += 1) {
          result.push(safeSerializeValue(input[i], depth + 1, seen));
        }
        if (input.length > limit) {
          result.push(`... +${input.length - limit} more items`);
        }
        return result;
      }

      let keys = [];
      try {
        keys = Object.keys(input).slice(0, 25);
      } catch {
        return '[UnenumerableObject]';
      }

      const record = {};
      for (const key of keys) {
        try {
          record[key] = safeSerializeValue(input[key], depth + 1, seen);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'unknown';
          record[key] = `[GetterError:${msg}]`;
        }
      }
      return record;
    }

    return String(input);
  } catch {
    return '[UnserializableValue]';
  }
}

export function serializeCause(cause) {
  if (cause === undefined || cause === null) {
    return null;
  }
  try {
    if (cause instanceof Error) {
      return {
        type: 'Error',
        name: cause.name || 'Error',
        message: truncateString(cause.message || 'No message provided'),
        stack: cause.stack ? truncateString(cause.stack, 500) : undefined,
      };
    }
    if (typeof cause === 'object') {
      const safe = safeSerializeValue(cause);
      return {
        type: Array.isArray(cause) ? 'Array' : 'Object',
        message: JSON.stringify(safe) || '[Object]',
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

export function createErrorLogger(options = {}) {
  const maxEntries =
    typeof options.maxEntries === 'number' &&
    Number.isInteger(options.maxEntries) &&
    options.maxEntries > 0
      ? options.maxEntries
      : DEFAULT_MAX_ENTRIES;

  let entries = [];
  let sequence = 0;
  const listeners = new Set();

  function notify() {
    const snapshot = [...entries];
    for (const listener of listeners) {
      try {
        listener(snapshot);
      } catch {
        // Isolate subscriber faults
      }
    }
  }

  function log(level, code, message, context = {}, cause = null) {
    try {
      sequence += 1;
      const safeLevel =
        level === 'info' || level === 'warn' || level === 'error' ? level : 'error';
      const safeCode =
        typeof code === 'string' && code.trim().length > 0
          ? truncateString(code.trim(), 64)
          : 'SYS_UNKNOWN_CODE';
      const safeMessage =
        typeof message === 'string' && message.trim().length > 0
          ? truncateString(message.trim(), 480)
          : 'An unspecified diagnostic event was recorded.';

      const serializedContext = safeSerializeValue(context);
      const contextObj =
        serializedContext &&
        typeof serializedContext === 'object' &&
        !Array.isArray(serializedContext)
          ? serializedContext
          : serializedContext !== undefined && serializedContext !== null
            ? { value: serializedContext }
            : {};

      const entry = {
        id: `log-${sequence}-${Date.now().toString(36)}`,
        sequence,
        timestamp: new Date().toISOString(),
        level: safeLevel,
        code: safeCode,
        message: safeMessage,
        context: contextObj,
        cause: serializeCause(cause),
      };

      entries = [entry, ...entries].slice(0, maxEntries);
      notify();
      return entry;
    } catch {
      return null;
    }
  }

  return {
    log,
    info(code, message, context) {
      return log('info', code, message, context, null);
    },
    warn(code, message, context, cause) {
      return log('warn', code, message, context, cause);
    },
    error(code, message, context, cause) {
      return log('error', code, message, context, cause);
    },
    getEntries() {
      return [...entries];
    },
    clear() {
      try {
        entries = [];
        notify();
      } catch {
        // Zero-throw safeguard
      }
    },
    subscribe(listener) {
      if (typeof listener !== 'function') {
        return () => undefined;
      }
      listeners.add(listener);
      try {
        listener([...entries]);
      } catch {
        // Ignore listener errors
      }
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const diagnosticLogger = createErrorLogger();

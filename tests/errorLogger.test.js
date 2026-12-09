import { describe, expect, it, vi } from 'vitest';
import { createErrorLogger } from '../src/modules/errorLogger.js';

describe('DiagnosticLogger — structured, non-crashing error logging', () => {
  it('records ISO timestamps, codes, messages, context, and root causes', () => {
    const logger = createErrorLogger();
    const cause = new TypeError('Expected integer copies');

    const entry = logger.error(
      'VAL_COPIES_TYPE',
      'Copies failed integer check.',
      { field: 'copies', received: 'three' },
      cause
    );

    expect(entry).not.toBeNull();
    expect(entry.level).toBe('error');
    expect(entry.code).toBe('VAL_COPIES_TYPE');
    expect(entry.message).toBe('Copies failed integer check.');
    expect(entry.context).toEqual({ field: 'copies', received: 'three' });
    expect(entry.cause).toMatchObject({
      type: 'Error',
      name: 'TypeError',
      message: 'Expected integer copies',
    });
    expect(Number.isNaN(Date.parse(entry.timestamp))).toBe(false);
  });

  it('never throws on circular references, BigInt, Symbol, NaN, or throwing getters', () => {
    const logger = createErrorLogger();
    const circular = { label: 'root' };
    circular.self = circular;

    const hostileContext = { safe: true };
    Object.defineProperty(hostileContext, 'trap', {
      enumerable: true,
      get() {
        throw new Error('Trap triggered');
      },
    });

    const entry = logger.error(
      'SYS_HOSTILE',
      'Testing hostile context serialization',
      {
        circular,
        hostileContext,
        big: BigInt(99),
        sym: Symbol('k'),
        nan: Number.NaN,
        inf: Number.POSITIVE_INFINITY,
      },
      circular
    );

    expect(entry).not.toBeNull();
    expect(entry.context.big).toBe('[BigInt:99]');
    expect(entry.context.nan).toBe('[NaN]');
    expect(entry.context.inf).toBe('[Infinity]');
    expect(entry.context.circular.self).toBe('[Circular]');
    expect(entry.context.hostileContext.trap).toContain('GetterError:Trap triggered');
    expect(entry.cause.message).toContain('[Circular]');
  });

  it('supports bounded entry limits, subscriptions, and clear()', () => {
    const logger = createErrorLogger({ maxEntries: 2 });
    const listener = vi.fn();
    const unsub = logger.subscribe(listener);

    logger.info('E1', 'One');
    logger.warn('E2', 'Two');
    logger.error('E3', 'Three');

    expect(logger.getEntries()).toHaveLength(2);
    expect(logger.getEntries()[0].code).toBe('E3');

    logger.clear();
    expect(logger.getEntries()).toHaveLength(0);

    unsub();
    const callCount = listener.mock.calls.length;
    logger.info('E4', 'After unsubscribe');
    expect(listener.mock.calls.length).toBe(callCount);
  });
});

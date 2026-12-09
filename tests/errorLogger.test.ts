import { describe, expect, it, vi } from 'vitest';
import { createErrorLogger } from '../src/core/errorLogger';

describe('DiagnosticLogger — structured, non-crashing error logging', () => {
  it('records ISO timestamps, codes, messages, context, and serialized Error causes', () => {
    const logger = createErrorLogger();
    const rootError = new TypeError('Expected integer copies');

    const entry = logger.error(
      'VAL_TOTALCOPIES_TYPE',
      'Total copies failed type guard.',
      { field: 'totalCopies', received: 'three' },
      rootError
    );

    expect(entry).not.toBeNull();
    expect(entry?.level).toBe('error');
    expect(entry?.code).toBe('VAL_TOTALCOPIES_TYPE');
    expect(entry?.message).toBe('Total copies failed type guard.');
    expect(entry?.context).toEqual({ field: 'totalCopies', received: 'three' });
    expect(entry?.cause?.type).toBe('Error');
    expect(entry?.cause?.name).toBe('TypeError');
    expect(entry?.cause?.message).toBe('Expected integer copies');
    expect(Number.isNaN(Date.parse(entry!.timestamp))).toBe(false);
  });

  it('never throws when given circular references, BigInt, Symbol, NaN, or throwing getters', () => {
    const logger = createErrorLogger();
    const circular: Record<string, unknown> = { tag: 'cycle' };
    circular.self = circular;

    const hostileContext: Record<string, unknown> = { ok: 1 };
    Object.defineProperty(hostileContext, 'trap', {
      enumerable: true,
      get() {
        throw new Error('Trap triggered');
      },
    });

    const entry = logger.error(
      'SYS_HOSTILE_INPUT',
      'Testing hostile serialization safety',
      {
        circular,
        hostileContext,
        big: BigInt(42),
        sym: Symbol('secret'),
        nan: Number.NaN,
        inf: Number.POSITIVE_INFINITY,
      },
      circular
    );

    expect(entry).not.toBeNull();
    expect(entry?.context.big).toBe('[BigInt:42]');
    expect(entry?.context.nan).toBe('[NaN]');
    expect(entry?.context.inf).toBe('[Infinity]');
    expect((entry?.context.circular as Record<string, unknown>).self).toBe('[Circular]');
    expect((entry?.context.hostileContext as Record<string, unknown>).trap).toContain(
      'GetterError:Trap triggered'
    );
    expect(entry?.cause?.message).toContain('[Circular]');
  });

  it('truncates excessively large strings in messages and context safely', () => {
    const logger = createErrorLogger();
    const entry = logger.warn('VAL_HUGE', 'M'.repeat(2000), { payload: 'X'.repeat(2000) });

    expect(entry).not.toBeNull();
    expect(entry!.message.length).toBeLessThan(600);
    expect(String(entry!.context.payload)).toContain('[truncated');
  });

  it('maintains bounded history, supports subscribe/unsubscribe, and clears cleanly', () => {
    const logger = createErrorLogger({ maxEntries: 3 });
    const listener = vi.fn();
    const unsubscribe = logger.subscribe(listener);

    logger.info('E1', 'First');
    logger.info('E2', 'Second');
    logger.info('E3', 'Third');
    logger.info('E4', 'Fourth');

    expect(logger.getEntries()).toHaveLength(3);
    expect(logger.getEntries()[0].code).toBe('E4');

    logger.clear();
    expect(logger.getEntries()).toHaveLength(0);

    unsubscribe();
    const callsBefore = listener.mock.calls.length;
    logger.info('E5', 'After unsubscribe');
    expect(listener.mock.calls.length).toBe(callsBefore);
  });
});

import { describe, expect, it } from 'vitest';
import {
  VALIDATION_LIMITS,
  parseStrictFormInteger,
  validateBookInput,
  validateSearchQuery,
} from '../src/modules/validation.js';

const VALID_BOOK = {
  title: 'The Art of Computer Programming',
  author: 'Donald Knuth',
  section: 'Computer Science',
  copies: 4,
  year: 1997,
};

describe('validateBookInput — valid & boundary payloads', () => {
  it('accepts valid book data and trims surrounding whitespace', () => {
    const res = validateBookInput({
      title: '  The Art of Computer Programming  ',
      author: '  Donald Knuth ',
      section: ' Computer Science ',
      copies: 4,
      year: 1997,
    });
    expect(res.ok).toBe(true);
    expect(res.data).toEqual(VALID_BOOK);
  });

  it('accepts exact min and max domain boundaries', () => {
    const minRes = validateBookInput({
      title: 'A',
      author: 'B',
      section: 'C',
      copies: VALIDATION_LIMITS.COPIES_MIN,
      year: VALIDATION_LIMITS.YEAR_MIN,
    });
    const maxRes = validateBookInput({
      title: 'T'.repeat(VALIDATION_LIMITS.TITLE_MAX),
      author: 'A'.repeat(VALIDATION_LIMITS.AUTHOR_MAX),
      section: 'S'.repeat(VALIDATION_LIMITS.SECTION_MAX),
      copies: VALIDATION_LIMITS.COPIES_MAX,
      year: VALIDATION_LIMITS.YEAR_MAX,
    });

    expect(minRes.ok).toBe(true);
    expect(maxRes.ok).toBe(true);
  });
});

describe('validateBookInput — empty & whitespace edge cases', () => {
  it('rejects empty strings and whitespace-only values across title, author, and section', () => {
    const emptyRes = validateBookInput({
      title: '',
      author: '   ',
      section: '\t\n',
      copies: 2,
      year: 2020,
    });

    expect(emptyRes.ok).toBe(false);
    expect(emptyRes.issues.map((i) => i.code)).toEqual([
      'VAL_TITLE_EMPTY',
      'VAL_AUTHOR_EMPTY',
      'VAL_SECTION_EMPTY',
    ]);
  });
});

describe('validateBookInput — very large strings & out-of-range numbers', () => {
  it('rejects oversized 10,000-character strings without freezing or throwing', () => {
    const huge = 'X'.repeat(10_000);
    const res = validateBookInput({
      title: huge,
      author: huge,
      section: huge,
      copies: 2,
      year: 2020,
    });

    expect(res.ok).toBe(false);
    expect(res.issues.map((i) => i.code)).toEqual([
      'VAL_TITLE_TOO_LONG',
      'VAL_AUTHOR_TOO_LONG',
      'VAL_SECTION_TOO_LONG',
    ]);
  });

  it('rejects out-of-range numbers including MAX_SAFE_INTEGER, zero, and negatives', () => {
    const highRes = validateBookInput({
      ...VALID_BOOK,
      copies: Number.MAX_SAFE_INTEGER,
      year: 999999,
    });
    expect(highRes.ok).toBe(false);
    expect(highRes.issues.map((i) => i.code)).toEqual([
      'VAL_COPIES_OUT_OF_RANGE',
      'VAL_YEAR_OUT_OF_RANGE',
    ]);

    const lowRes = validateBookInput({
      ...VALID_BOOK,
      copies: 0,
      year: 1449,
    });
    expect(lowRes.ok).toBe(false);
    expect(lowRes.issues.map((i) => i.code)).toEqual([
      'VAL_COPIES_OUT_OF_RANGE',
      'VAL_YEAR_OUT_OF_RANGE',
    ]);
  });
});

describe('validateBookInput — wrong types (null, arrays, objects, booleans, NaN, non-integers)', () => {
  it('rejects booleans, arrays, plain objects, and null on individual fields', () => {
    const res = validateBookInput({
      title: true,
      author: ['Donald Knuth'],
      section: { name: 'CS' },
      copies: false,
      year: null,
    });

    expect(res.ok).toBe(false);
    const byField = Object.fromEntries(res.issues.map((i) => [i.field, i]));
    expect(byField.title.receivedType).toBe('boolean');
    expect(byField.author.receivedType).toBe('array');
    expect(byField.section.receivedType).toBe('object');
    expect(byField.copies.receivedType).toBe('boolean');
    expect(byField.year.receivedType).toBe('null');
  });

  it('rejects NaN, Infinity, and non-integer floats on copies and year', () => {
    const nanRes = validateBookInput({
      ...VALID_BOOK,
      copies: Number.NaN,
      year: Number.POSITIVE_INFINITY,
    });
    expect(nanRes.ok).toBe(false);
    expect(nanRes.issues.map((i) => i.code)).toEqual([
      'VAL_COPIES_NOT_FINITE',
      'VAL_YEAR_NOT_FINITE',
    ]);

    const floatRes = validateBookInput({
      ...VALID_BOOK,
      copies: 2.5,
      year: 2020.75,
    });
    expect(floatRes.ok).toBe(false);
    expect(floatRes.issues.map((i) => i.code)).toEqual([
      'VAL_COPIES_NON_INTEGER',
      'VAL_YEAR_NON_INTEGER',
    ]);
  });

  it('rejects null, undefined, arrays, booleans, numbers, and strings as root payload', () => {
    for (const badPayload of [null, undefined, [], ['book'], true, 42, 'invalid']) {
      const res = validateBookInput(badPayload);
      expect(res.ok).toBe(false);
      expect(res.issues[0].code).toBe('VAL_PAYLOAD_TYPE');
    }
  });

  it('catches hostile throwing getters safely without crashing', () => {
    const hostile = {};
    Object.defineProperty(hostile, 'title', {
      enumerable: true,
      get() {
        throw new Error('Getter fault');
      },
    });
    const res = validateBookInput(hostile);
    expect(res.ok).toBe(false);
    expect(res.issues[0].code).toBe('VAL_HOSTILE_GETTER');
  });
});

describe('validateSearchQuery & parseStrictFormInteger', () => {
  it('handles wrong types and oversized search strings safely', () => {
    expect(validateSearchQuery(null)).toEqual({ valid: true, sanitized: '', issue: null });
    expect(validateSearchQuery(['query']).valid).toBe(false);
    expect(validateSearchQuery(true).valid).toBe(false);

    const longSearch = validateSearchQuery('a'.repeat(500));
    expect(longSearch.valid).toBe(false);
    expect(longSearch.sanitized.length).toBe(VALIDATION_LIMITS.SEARCH_MAX);
    expect(longSearch.issue.code).toBe('VAL_SEARCH_TOO_LONG');
  });

  it('parses valid integer form strings and preserves invalid inputs for validator rejection', () => {
    expect(parseStrictFormInteger('2024')).toBe(2024);
    expect(parseStrictFormInteger('2024.5')).toBe(2024.5);
    expect(parseStrictFormInteger('abc')).toBe('abc');
    expect(parseStrictFormInteger('   ')).toBe('');
  });
});

import { describe, expect, it } from 'vitest';
import {
  VALIDATION_LIMITS,
  parseStrictIntegerFromForm,
  validateBookInput,
  validateBorrowerName,
  validateSearchQuery,
} from '../src/core/validation';

const VALID_BOOK = {
  title: 'The Art of Computer Programming',
  author: 'Donald Knuth',
  isbn: '978-0-201-89683-1',
  publicationYear: 1997,
  totalCopies: 4,
  category: 'Computer Science',
  shelfCode: 'cs-101',
};

describe('validateBookInput — baseline & boundary valid inputs', () => {
  it('accepts a valid ISBN-13 book payload and normalizes trimmed/uppercase fields', () => {
    const res = validateBookInput({
      ...VALID_BOOK,
      title: '  The Art of Computer Programming  ',
      shelfCode: 'cs-101',
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.title).toBe('The Art of Computer Programming');
      expect(res.data.shelfCode).toBe('CS-101');
      expect(res.data.publicationYear).toBe(1997);
    }
  });

  it('accepts ISBN-10 with trailing X and boundary year/copies limits', () => {
    const res = validateBookInput({
      title: 'A',
      author: 'B',
      isbn: '0-306-40615-x',
      publicationYear: VALIDATION_LIMITS.YEAR_MIN,
      totalCopies: VALIDATION_LIMITS.COPIES_MAX,
      category: 'Reference',
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.isbn).toBe('0-306-40615-X');
      expect(res.data.shelfCode).toBe('GEN-01');
    }
  });
});

describe('validateBookInput — empty & whitespace edge cases', () => {
  it('rejects empty strings across title, author, isbn, and category', () => {
    const res = validateBookInput({
      title: '',
      author: '',
      isbn: '',
      publicationYear: 2020,
      totalCopies: 1,
      category: '',
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      const codes = res.issues.map((i) => i.code);
      expect(codes).toContain('VAL_TITLE_EMPTY');
      expect(codes).toContain('VAL_AUTHOR_EMPTY');
      expect(codes).toContain('VAL_ISBN_EMPTY');
      expect(codes).toContain('VAL_CATEGORY_EMPTY');
    }
  });

  it('rejects whitespace-only strings including spaces, tabs, and newlines', () => {
    const res = validateBookInput({
      ...VALID_BOOK,
      title: '   \t\n  ',
      author: '   ',
      isbn: ' \n ',
      category: '\t',
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues).toHaveLength(4);
      expect(res.issues.every((i) => i.code.endsWith('_EMPTY'))).toBe(true);
    }
  });
});

describe('validateBookInput — very large strings & numbers', () => {
  it('rejects oversized 10,000-character strings safely without hanging', () => {
    const huge = 'Z'.repeat(10_000);
    const res = validateBookInput({
      ...VALID_BOOK,
      title: huge,
      author: huge,
      isbn: huge,
      category: huge,
      shelfCode: huge,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      const codes = res.issues.map((i) => i.code);
      expect(codes).toContain('VAL_TITLE_TOO_LONG');
      expect(codes).toContain('VAL_AUTHOR_TOO_LONG');
      expect(codes).toContain('VAL_ISBN_TOO_LONG');
      expect(codes).toContain('VAL_CATEGORY_TOO_LONG');
      expect(codes).toContain('VAL_SHELFCODE_TOO_LONG');
    }
  });

  it('rejects out-of-range and very large integers including MAX_SAFE_INTEGER and negatives', () => {
    const res = validateBookInput({
      ...VALID_BOOK,
      publicationYear: Number.MAX_SAFE_INTEGER,
      totalCopies: 1_000_000_000,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues.map((i) => i.code)).toEqual([
        'VAL_PUBLICATIONYEAR_OUT_OF_RANGE',
        'VAL_TOTALCOPIES_OUT_OF_RANGE',
      ]);
    }

    const negRes = validateBookInput({
      ...VALID_BOOK,
      publicationYear: 1449,
      totalCopies: 0,
    });
    expect(negRes.ok).toBe(false);
    if (!negRes.ok) {
      expect(negRes.issues.map((i) => i.code)).toEqual([
        'VAL_PUBLICATIONYEAR_OUT_OF_RANGE',
        'VAL_TOTALCOPIES_OUT_OF_RANGE',
      ]);
    }
  });
});

describe('validateBookInput — wrong types (booleans, arrays, objects, NaN, floats, null/undefined)', () => {
  it('rejects booleans, arrays, plain objects, and null/undefined on fields', () => {
    const res = validateBookInput({
      title: true,
      author: ['Donald Knuth'],
      isbn: { value: '9780201896831' },
      publicationYear: false,
      totalCopies: [3],
      category: null,
      shelfCode: undefined,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      const byField = Object.fromEntries(res.issues.map((i) => [i.field, i]));
      expect(byField.title.receivedType).toBe('boolean');
      expect(byField.author.receivedType).toBe('array');
      expect(byField.isbn.receivedType).toBe('object');
      expect(byField.publicationYear.receivedType).toBe('boolean');
      expect(byField.totalCopies.receivedType).toBe('array');
      expect(byField.category.receivedType).toBe('null');
    }
  });

  it('rejects NaN, Infinity, -Infinity, and non-integer floats', () => {
    const nanRes = validateBookInput({
      ...VALID_BOOK,
      publicationYear: Number.NaN,
      totalCopies: Number.POSITIVE_INFINITY,
    });
    expect(nanRes.ok).toBe(false);
    if (!nanRes.ok) {
      expect(nanRes.issues.map((i) => i.code)).toEqual([
        'VAL_PUBLICATIONYEAR_NOT_FINITE',
        'VAL_TOTALCOPIES_NOT_FINITE',
      ]);
    }

    const floatRes = validateBookInput({
      ...VALID_BOOK,
      publicationYear: 2020.5,
      totalCopies: 3.14,
    });
    expect(floatRes.ok).toBe(false);
    if (!floatRes.ok) {
      expect(floatRes.issues.map((i) => i.code)).toEqual([
        'VAL_PUBLICATIONYEAR_NON_INTEGER',
        'VAL_TOTALCOPIES_NON_INTEGER',
      ]);
    }
  });

  it('rejects non-object root payloads (null, undefined, array, boolean, number, string) without throwing', () => {
    const badPayloads: unknown[] = [null, undefined, [], ['book'], true, 42, 'string', () => ({})];
    for (const bad of badPayloads) {
      const res = validateBookInput(bad);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.issues[0].code).toBe('VAL_PAYLOAD_TYPE');
      }
    }
  });

  it('safely rejects hostile objects with throwing getters without crashing', () => {
    const hostile = {};
    Object.defineProperty(hostile, 'title', {
      enumerable: true,
      get() {
        throw new Error('Getter explosion');
      },
    });
    const res = validateBookInput(hostile);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues[0].code).toBe('VAL_HOSTILE_GETTER');
    }
  });
});

describe('validateBorrowerName, validateSearchQuery & parseStrictIntegerFromForm', () => {
  it('validates borrower names against empty, oversized, and wrong-type inputs', () => {
    expect(validateBorrowerName('').ok).toBe(false);
    expect(validateBorrowerName('   ').ok).toBe(false);
    expect(validateBorrowerName('A').ok).toBe(false);
    expect(validateBorrowerName('X'.repeat(200)).ok).toBe(false);
    expect(validateBorrowerName(12345).ok).toBe(false);
    expect(validateBorrowerName(null).ok).toBe(false);
    expect(validateBorrowerName({ name: 'Ada' }).ok).toBe(false);

    const valid = validateBorrowerName('  Ada Lovelace  ');
    expect(valid.ok).toBe(true);
    if (valid.ok) expect(valid.data.borrowerName).toBe('Ada Lovelace');
  });

  it('handles oversized and wrong-type search queries defensively', () => {
    expect(validateSearchQuery(null)).toEqual({ valid: true, sanitized: '', issue: null });
    expect(validateSearchQuery(['array']).valid).toBe(false);
    expect(validateSearchQuery(true).valid).toBe(false);

    const oversized = validateSearchQuery('q'.repeat(500));
    expect(oversized.valid).toBe(false);
    expect(oversized.sanitized.length).toBe(VALIDATION_LIMITS.SEARCH_MAX);
    expect(oversized.issue?.code).toBe('VAL_SEARCH_TOO_LONG');
  });

  it('parses strict form integers while preserving invalid decimals or strings for validator rejection', () => {
    expect(parseStrictIntegerFromForm('2024')).toBe(2024);
    expect(parseStrictIntegerFromForm('2024.5')).toBe(2024.5);
    expect(parseStrictIntegerFromForm('abc')).toBe('abc');
    expect(parseStrictIntegerFromForm('   ')).toBe('');
  });
});

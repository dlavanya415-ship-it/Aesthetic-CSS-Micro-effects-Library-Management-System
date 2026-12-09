export const VALIDATION_LIMITS = {
  TITLE_MIN: 1,
  TITLE_MAX: 120,
  AUTHOR_MIN: 1,
  AUTHOR_MAX: 80,
  CATEGORY_MIN: 1,
  CATEGORY_MAX: 40,
  ISBN_MAX_RAW: 32,
  SHELF_MAX: 24,
  BORROWER_MIN: 2,
  BORROWER_MAX: 80,
  YEAR_MIN: 1450,
  YEAR_MAX: 2030,
  COPIES_MIN: 1,
  COPIES_MAX: 500,
  SEARCH_MAX: 120,
} as const;

export const BOOK_CATEGORIES = [
  'Computer Science',
  'Literature',
  'History',
  'Mathematics',
  'Design & Architecture',
  'Philosophy',
  'Natural Sciences',
  'Reference',
] as const;

export type BookCategory = (typeof BOOK_CATEGORIES)[number];

export interface ValidationIssue {
  field: string;
  code: string;
  message: string;
  receivedType: string;
}

export interface ValidatedBookInput {
  title: string;
  author: string;
  isbn: string;
  publicationYear: number;
  totalCopies: number;
  category: string;
  shelfCode: string;
}

export type ValidationResult<T> =
  | { ok: true; data: T; issues: [] }
  | { ok: false; data: null; issues: ValidationIssue[] };

export function describeType(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 'NaN';
    if (!Number.isFinite(value)) return 'Infinity';
    return Number.isInteger(value) ? 'integer' : 'float';
  }
  return typeof value;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function safeReadProp(obj: Record<string, unknown>, key: string): { ok: true; value: unknown } | { ok: false; error: unknown } {
  try {
    return { ok: true, value: obj[key] };
  } catch (error) {
    return { ok: false, error };
  }
}

function validateRequiredString(
  value: unknown,
  field: string,
  label: string,
  minLen: number,
  maxLen: number
): { ok: true; value: string } | { ok: false; issue: ValidationIssue } {
  const receivedType = describeType(value);
  if (typeof value !== 'string') {
    return {
      ok: false,
      issue: {
        field,
        code: `VAL_${field.toUpperCase()}_TYPE`,
        message: `${label} must be a text string (received ${receivedType}).`,
        receivedType,
      },
    };
  }

  // Reject massive raw strings before expensive normalization
  if (value.length > maxLen * 4 && value.trim().length > maxLen) {
    return {
      ok: false,
      issue: {
        field,
        code: `VAL_${field.toUpperCase()}_TOO_LONG`,
        message: `${label} exceeds maximum length of ${maxLen} characters (${value.trim().length} provided).`,
        receivedType,
      },
    };
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      issue: {
        field,
        code: `VAL_${field.toUpperCase()}_EMPTY`,
        message: `${label} cannot be empty or whitespace only.`,
        receivedType,
      },
    };
  }

  if (trimmed.length < minLen) {
    return {
      ok: false,
      issue: {
        field,
        code: `VAL_${field.toUpperCase()}_TOO_SHORT`,
        message: `${label} must be at least ${minLen} characters.`,
        receivedType,
      },
    };
  }

  if (trimmed.length > maxLen) {
    return {
      ok: false,
      issue: {
        field,
        code: `VAL_${field.toUpperCase()}_TOO_LONG`,
        message: `${label} must not exceed ${maxLen} characters (received ${trimmed.length}).`,
        receivedType,
      },
    };
  }

  return { ok: true, value: trimmed };
}

function validateStrictInteger(
  value: unknown,
  field: string,
  label: string,
  min: number,
  max: number
): { ok: true; value: number } | { ok: false; issue: ValidationIssue } {
  const receivedType = describeType(value);
  if (typeof value !== 'number') {
    return {
      ok: false,
      issue: {
        field,
        code: `VAL_${field.toUpperCase()}_TYPE`,
        message: `${label} must be a whole number (received ${receivedType}).`,
        receivedType,
      },
    };
  }

  if (Number.isNaN(value) || !Number.isFinite(value)) {
    return {
      ok: false,
      issue: {
        field,
        code: `VAL_${field.toUpperCase()}_NOT_FINITE`,
        message: `${label} must be a finite number (received ${receivedType}).`,
        receivedType,
      },
    };
  }

  if (!Number.isInteger(value)) {
    return {
      ok: false,
      issue: {
        field,
        code: `VAL_${field.toUpperCase()}_NON_INTEGER`,
        message: `${label} must be an integer without decimals (received ${value}).`,
        receivedType,
      },
    };
  }

  if (value < min || value > max) {
    return {
      ok: false,
      issue: {
        field,
        code: `VAL_${field.toUpperCase()}_OUT_OF_RANGE`,
        message: `${label} must be between ${min} and ${max} (received ${value}).`,
        receivedType,
      },
    };
  }

  return { ok: true, value };
}

export function normalizeAndValidateIsbn(
  value: unknown
): { ok: true; value: string } | { ok: false; issue: ValidationIssue } {
  const receivedType = describeType(value);
  if (typeof value !== 'string') {
    return {
      ok: false,
      issue: {
        field: 'isbn',
        code: 'VAL_ISBN_TYPE',
        message: `ISBN must be a string (received ${receivedType}).`,
        receivedType,
      },
    };
  }

  if (value.length > VALIDATION_LIMITS.ISBN_MAX_RAW * 2) {
    return {
      ok: false,
      issue: {
        field: 'isbn',
        code: 'VAL_ISBN_TOO_LONG',
        message: `ISBN exceeds maximum allowed length of ${VALIDATION_LIMITS.ISBN_MAX_RAW} characters.`,
        receivedType,
      },
    };
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      issue: {
        field: 'isbn',
        code: 'VAL_ISBN_EMPTY',
        message: 'ISBN cannot be empty or whitespace only.',
        receivedType,
      },
    };
  }

  if (trimmed.length > VALIDATION_LIMITS.ISBN_MAX_RAW) {
    return {
      ok: false,
      issue: {
        field: 'isbn',
        code: 'VAL_ISBN_TOO_LONG',
        message: `ISBN exceeds maximum allowed length of ${VALIDATION_LIMITS.ISBN_MAX_RAW} characters.`,
        receivedType,
      },
    };
  }

  // Only digits, hyphens, spaces, and optional trailing X allowed
  if (!/^[0-9Xx\-\s]+$/.test(trimmed)) {
    return {
      ok: false,
      issue: {
        field: 'isbn',
        code: 'VAL_ISBN_FORMAT',
        message: 'ISBN may only contain digits, hyphens, spaces, or a trailing X.',
        receivedType,
      },
    };
  }

  const compact = trimmed.replace(/[\s-]+/g, '').toUpperCase();
  const isValid10 = /^[0-9]{9}[0-9X]$/.test(compact);
  const isValid13 = /^[0-9]{13}$/.test(compact);

  if (!isValid10 && !isValid13) {
    return {
      ok: false,
      issue: {
        field: 'isbn',
        code: 'VAL_ISBN_LENGTH',
        message: 'ISBN must contain 10 characters (ISBN-10) or 13 digits (ISBN-13).',
        receivedType,
      },
    };
  }

  return { ok: true, value: trimmed.toUpperCase() };
}

/**
 * Helper for converting HTML form string fields into strictly typed numeric values
 * before passing to validateBookInput. Rejects decimals, whitespace, and non-numeric strings.
 */
export function parseStrictIntegerFromForm(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return '';
  if (!/^-?\d+$/.test(trimmed)) {
    const asNum = Number(trimmed);
    return Number.isNaN(asNum) ? trimmed : asNum;
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) {
    return Number.MAX_SAFE_INTEGER + 1;
  }
  return parsed;
}

export function validateBookInput(payload: unknown): ValidationResult<ValidatedBookInput> {
  try {
    if (!isPlainRecord(payload)) {
      const receivedType = describeType(payload);
      return {
        ok: false,
        data: null,
        issues: [
          {
            field: 'payload',
            code: 'VAL_PAYLOAD_TYPE',
            message: `Book input must be a plain object (received ${receivedType}).`,
            receivedType,
          },
        ],
      };
    }

    const issues: ValidationIssue[] = [];

    const rawTitle = safeReadProp(payload, 'title');
    const rawAuthor = safeReadProp(payload, 'author');
    const rawIsbn = safeReadProp(payload, 'isbn');
    const rawYear = safeReadProp(payload, 'publicationYear');
    const rawCopies = safeReadProp(payload, 'totalCopies');
    const rawCategory = safeReadProp(payload, 'category');
    const rawShelf = safeReadProp(payload, 'shelfCode');

    if (!rawTitle.ok || !rawAuthor.ok || !rawIsbn.ok || !rawYear.ok || !rawCopies.ok || !rawCategory.ok || !rawShelf.ok) {
      return {
        ok: false,
        data: null,
        issues: [
          {
            field: 'payload',
            code: 'VAL_HOSTILE_GETTER',
            message: 'Book payload contains an unreadable property getter.',
            receivedType: 'object',
          },
        ],
      };
    }

    const titleRes = validateRequiredString(
      rawTitle.value,
      'title',
      'Book title',
      VALIDATION_LIMITS.TITLE_MIN,
      VALIDATION_LIMITS.TITLE_MAX
    );
    if (!titleRes.ok) issues.push(titleRes.issue);

    const authorRes = validateRequiredString(
      rawAuthor.value,
      'author',
      'Author name',
      VALIDATION_LIMITS.AUTHOR_MIN,
      VALIDATION_LIMITS.AUTHOR_MAX
    );
    if (!authorRes.ok) issues.push(authorRes.issue);

    const isbnRes = normalizeAndValidateIsbn(rawIsbn.value);
    if (!isbnRes.ok) issues.push(isbnRes.issue);

    const yearRes = validateStrictInteger(
      rawYear.value,
      'publicationYear',
      'Publication year',
      VALIDATION_LIMITS.YEAR_MIN,
      VALIDATION_LIMITS.YEAR_MAX
    );
    if (!yearRes.ok) issues.push(yearRes.issue);

    const copiesRes = validateStrictInteger(
      rawCopies.value,
      'totalCopies',
      'Total copies',
      VALIDATION_LIMITS.COPIES_MIN,
      VALIDATION_LIMITS.COPIES_MAX
    );
    if (!copiesRes.ok) issues.push(copiesRes.issue);

    const categoryRes = validateRequiredString(
      rawCategory.value,
      'category',
      'Category',
      VALIDATION_LIMITS.CATEGORY_MIN,
      VALIDATION_LIMITS.CATEGORY_MAX
    );
    if (!categoryRes.ok) issues.push(categoryRes.issue);

    let shelfCode = 'GEN-01';
    if (rawShelf.value !== undefined && rawShelf.value !== null && rawShelf.value !== '') {
      const shelfRes = validateRequiredString(
        rawShelf.value,
        'shelfCode',
        'Shelf location',
        1,
        VALIDATION_LIMITS.SHELF_MAX
      );
      if (!shelfRes.ok) {
        issues.push(shelfRes.issue);
      } else {
        shelfCode = shelfRes.value.toUpperCase();
      }
    } else if (rawShelf.value !== undefined && rawShelf.value !== '') {
      const receivedType = describeType(rawShelf.value);
      issues.push({
        field: 'shelfCode',
        code: 'VAL_SHELFCODE_TYPE',
        message: `Shelf location must be a text string (received ${receivedType}).`,
        receivedType,
      });
    }

    if (
      issues.length > 0 ||
      !titleRes.ok ||
      !authorRes.ok ||
      !isbnRes.ok ||
      !yearRes.ok ||
      !copiesRes.ok ||
      !categoryRes.ok
    ) {
      return { ok: false, data: null, issues };
    }

    return {
      ok: true,
      issues: [],
      data: {
        title: titleRes.value,
        author: authorRes.value,
        isbn: isbnRes.value,
        publicationYear: yearRes.value,
        totalCopies: copiesRes.value,
        category: categoryRes.value,
        shelfCode,
      },
    };
  } catch {
    return {
      ok: false,
      data: null,
      issues: [
        {
          field: 'payload',
          code: 'VAL_UNEXPECTED_FAULT',
          message: 'Validation safely aborted due to malformed input structure.',
          receivedType: describeType(payload),
        },
      ],
    };
  }
}

export function validateBorrowerName(
  borrower: unknown
): ValidationResult<{ borrowerName: string }> {
  try {
    const res = validateRequiredString(
      borrower,
      'borrowerName',
      'Borrower name',
      VALIDATION_LIMITS.BORROWER_MIN,
      VALIDATION_LIMITS.BORROWER_MAX
    );
    if (!res.ok) {
      return { ok: false, data: null, issues: [res.issue] };
    }
    return { ok: true, data: { borrowerName: res.value }, issues: [] };
  } catch {
    return {
      ok: false,
      data: null,
      issues: [
        {
          field: 'borrowerName',
          code: 'VAL_BORROWER_FAULT',
          message: 'Borrower validation encountered an invalid value.',
          receivedType: describeType(borrower),
        },
      ],
    };
  }
}

export function validateSearchQuery(query: unknown): {
  valid: boolean;
  sanitized: string;
  issue: ValidationIssue | null;
} {
  try {
    if (query === undefined || query === null) {
      return { valid: true, sanitized: '', issue: null };
    }
    const receivedType = describeType(query);
    if (typeof query !== 'string') {
      return {
        valid: false,
        sanitized: '',
        issue: {
          field: 'searchQuery',
          code: 'VAL_SEARCH_TYPE',
          message: `Search query must be text (received ${receivedType}).`,
          receivedType,
        },
      };
    }
    if (query.length > VALIDATION_LIMITS.SEARCH_MAX) {
      return {
        valid: false,
        sanitized: query.slice(0, VALIDATION_LIMITS.SEARCH_MAX).trim(),
        issue: {
          field: 'searchQuery',
          code: 'VAL_SEARCH_TOO_LONG',
          message: `Search query truncated to ${VALIDATION_LIMITS.SEARCH_MAX} characters.`,
          receivedType,
        },
      };
    }
    return { valid: true, sanitized: query.trim(), issue: null };
  } catch {
    return {
      valid: false,
      sanitized: '',
      issue: {
        field: 'searchQuery',
        code: 'VAL_SEARCH_FAULT',
        message: 'Search input could not be processed.',
        receivedType: describeType(query),
      },
    };
  }
}

export const VALIDATION_LIMITS = {
  TITLE_MIN: 1,
  TITLE_MAX: 120,
  AUTHOR_MIN: 1,
  AUTHOR_MAX: 80,
  SECTION_MIN: 1,
  SECTION_MAX: 40,
  COPIES_MIN: 1,
  COPIES_MAX: 500,
  YEAR_MIN: 1450,
  YEAR_MAX: 2030,
  SEARCH_MAX: 120,
};

export const LIBRARY_SECTIONS = [
  'Computer Science',
  'Literature',
  'History',
  'Mathematics',
  'Design & Architecture',
  'Philosophy',
  'Natural Sciences',
  'Reference',
];

export function describeType(value) {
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

function isPlainRecord(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function safeReadProperty(obj, key) {
  try {
    return { ok: true, value: obj[key] };
  } catch (error) {
    return { ok: false, error };
  }
}

function validateRequiredString(value, field, label, minLen, maxLen) {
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

  if (value.length > maxLen * 4 && value.trim().length > maxLen) {
    return {
      ok: false,
      issue: {
        field,
        code: `VAL_${field.toUpperCase()}_TOO_LONG`,
        message: `${label} exceeds the ${maxLen}-character maximum.`,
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
        message: `${label} must be at least ${minLen} character(s).`,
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

function validateStrictInteger(value, field, label, min, max) {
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

/**
 * Converts HTML text input values into strictly typed numbers or preserves
 * non-numeric values so validateBookInput reports accurate type/format errors.
 */
export function parseStrictFormInteger(raw) {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return '';
  if (!/^-?\d+$/.test(trimmed)) {
    const asNumber = Number(trimmed);
    return Number.isNaN(asNumber) ? trimmed : asNumber;
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) {
    return Number.MAX_SAFE_INTEGER + 1;
  }
  return parsed;
}

export function validateBookInput(payload) {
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
            message: `Book payload must be a plain object (received ${receivedType}).`,
            receivedType,
          },
        ],
      };
    }

    const rawTitle = safeReadProperty(payload, 'title');
    const rawAuthor = safeReadProperty(payload, 'author');
    const rawSection = safeReadProperty(payload, 'section');
    const rawCopies = safeReadProperty(payload, 'copies');
    const rawYear = safeReadProperty(payload, 'year');

    if (
      !rawTitle.ok ||
      !rawAuthor.ok ||
      !rawSection.ok ||
      !rawCopies.ok ||
      !rawYear.ok
    ) {
      return {
        ok: false,
        data: null,
        issues: [
          {
            field: 'payload',
            code: 'VAL_HOSTILE_GETTER',
            message: 'Book input contains an unreadable property getter.',
            receivedType: 'object',
          },
        ],
      };
    }

    const issues = [];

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
      'Author',
      VALIDATION_LIMITS.AUTHOR_MIN,
      VALIDATION_LIMITS.AUTHOR_MAX
    );
    if (!authorRes.ok) issues.push(authorRes.issue);

    const sectionRes = validateRequiredString(
      rawSection.value,
      'section',
      'Section',
      VALIDATION_LIMITS.SECTION_MIN,
      VALIDATION_LIMITS.SECTION_MAX
    );
    if (!sectionRes.ok) issues.push(sectionRes.issue);

    const copiesRes = validateStrictInteger(
      rawCopies.value,
      'copies',
      'Copies',
      VALIDATION_LIMITS.COPIES_MIN,
      VALIDATION_LIMITS.COPIES_MAX
    );
    if (!copiesRes.ok) issues.push(copiesRes.issue);

    const yearRes = validateStrictInteger(
      rawYear.value,
      'year',
      'Publication year',
      VALIDATION_LIMITS.YEAR_MIN,
      VALIDATION_LIMITS.YEAR_MAX
    );
    if (!yearRes.ok) issues.push(yearRes.issue);

    if (issues.length > 0) {
      return { ok: false, data: null, issues };
    }

    return {
      ok: true,
      issues: [],
      data: {
        title: titleRes.value,
        author: authorRes.value,
        section: sectionRes.value,
        copies: copiesRes.value,
        year: yearRes.value,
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
          message: 'Validation safely aborted on malformed input.',
          receivedType: describeType(payload),
        },
      ],
    };
  }
}

export function validateSearchQuery(query) {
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
          field: 'search',
          code: 'VAL_SEARCH_TYPE',
          message: `Search query must be a string (received ${receivedType}).`,
          receivedType,
        },
      };
    }
    if (query.length > VALIDATION_LIMITS.SEARCH_MAX) {
      return {
        valid: false,
        sanitized: query.slice(0, VALIDATION_LIMITS.SEARCH_MAX).trim(),
        issue: {
          field: 'search',
          code: 'VAL_SEARCH_TOO_LONG',
          message: `Search query exceeded ${VALIDATION_LIMITS.SEARCH_MAX} characters and was truncated.`,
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
        field: 'search',
        code: 'VAL_SEARCH_FAULT',
        message: 'Search input could not be processed.',
        receivedType: describeType(query),
      },
    };
  }
}

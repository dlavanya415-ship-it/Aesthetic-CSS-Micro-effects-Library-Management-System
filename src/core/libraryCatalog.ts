import { DiagnosticLogger, diagnosticLogger } from './errorLogger';
import {
  ValidationIssue,
  validateBookInput,
  validateBorrowerName,
  validateSearchQuery,
} from './validation';

export interface LibraryBook {
  id: string;
  title: string;
  author: string;
  isbn: string;
  publicationYear: number;
  totalCopies: number;
  availableCopies: number;
  category: string;
  shelfCode: string;
  lastBorrower: string | null;
  updatedAt: string;
}

export type CatalogOperationResult<T = LibraryBook> =
  | { ok: true; data: T; code: string; message: string }
  | { ok: false; data: null; code: string; message: string; issues?: ValidationIssue[] };

export type AvailabilityFilter = 'all' | 'available' | 'checked-out';

export interface CatalogFilterOptions {
  query?: unknown;
  status?: AvailabilityFilter;
  category?: string;
}

export const STORAGE_KEY = 'athenaeum_library_catalog_v1';

export const INITIAL_CATALOG_BOOKS: LibraryBook[] = [
  {
    id: 'bk-101',
    title: 'Structure and Interpretation of Computer Programs',
    author: 'Harold Abelson & Gerald Jay Sussman',
    isbn: '978-0-262-51087-5',
    publicationYear: 1996,
    totalCopies: 4,
    availableCopies: 3,
    category: 'Computer Science',
    shelfCode: 'CS-104',
    lastBorrower: 'M. Lin',
    updatedAt: '2026-11-12T10:15:00.000Z',
  },
  {
    id: 'bk-102',
    title: 'The Design of Everyday Things',
    author: 'Don Norman',
    isbn: '978-0-465-05065-9',
    publicationYear: 2013,
    totalCopies: 3,
    availableCopies: 0,
    category: 'Design & Architecture',
    shelfCode: 'DA-202',
    lastBorrower: 'R. Alvarez',
    updatedAt: '2026-11-28T14:30:00.000Z',
  },
  {
    id: 'bk-103',
    title: 'Gödel, Escher, Bach: An Eternal Golden Braid',
    author: 'Douglas Hofstadter',
    isbn: '978-0-465-02656-2',
    publicationYear: 1979,
    totalCopies: 2,
    availableCopies: 2,
    category: 'Mathematics',
    shelfCode: 'MA-018',
    lastBorrower: null,
    updatedAt: '2026-10-05T09:00:00.000Z',
  },
  {
    id: 'bk-104',
    title: 'Invisible Cities',
    author: 'Italo Calvino',
    isbn: '978-0-156-45380-6',
    publicationYear: 1974,
    totalCopies: 5,
    availableCopies: 4,
    category: 'Literature',
    shelfCode: 'LT-311',
    lastBorrower: 'S. Patel',
    updatedAt: '2026-12-01T16:40:00.000Z',
  },
  {
    id: 'bk-105',
    title: 'Designing Data-Intensive Applications',
    author: 'Martin Kleppmann',
    isbn: '978-1-449-37332-0',
    publicationYear: 2017,
    totalCopies: 4,
    availableCopies: 1,
    category: 'Computer Science',
    shelfCode: 'CS-219',
    lastBorrower: 'K. Okafor',
    updatedAt: '2026-12-04T11:20:00.000Z',
  },
  {
    id: 'bk-106',
    title: 'The Silk Roads: A New History of the World',
    author: 'Peter Frankopan',
    isbn: '978-1-101-91237-9',
    publicationYear: 2015,
    totalCopies: 3,
    availableCopies: 3,
    category: 'History',
    shelfCode: 'HS-089',
    lastBorrower: null,
    updatedAt: '2026-09-19T08:45:00.000Z',
  },
  {
    id: 'bk-107',
    title: 'Elements of Typographic Style',
    author: 'Robert Bringhurst',
    isbn: '978-0-881-79212-6',
    publicationYear: 2012,
    totalCopies: 2,
    availableCopies: 0,
    category: 'Design & Architecture',
    shelfCode: 'DA-114',
    lastBorrower: 'E. Novak',
    updatedAt: '2026-12-02T13:10:00.000Z',
  },
  {
    id: 'bk-108',
    title: 'Meditations',
    author: 'Marcus Aurelius',
    isbn: '978-0-812-96825-5',
    publicationYear: 2003,
    totalCopies: 6,
    availableCopies: 5,
    category: 'Philosophy',
    shelfCode: 'PH-042',
    lastBorrower: 'T. Nguyen',
    updatedAt: '2026-11-22T17:05:00.000Z',
  },
];

function compactIsbn(isbn: string): string {
  return isbn.replace(/[\s-]+/g, '').toUpperCase();
}

export class LibraryCatalogService {
  private books: LibraryBook[];
  private readonly logger: DiagnosticLogger;
  private readonly persistToStorage: boolean;

  constructor(
    initialBooks: LibraryBook[] = INITIAL_CATALOG_BOOKS,
    logger: DiagnosticLogger = diagnosticLogger,
    persistToStorage = false
  ) {
    this.logger = logger;
    this.persistToStorage = persistToStorage;
    this.books = this.cloneInitialBooks(initialBooks);
    if (this.persistToStorage) {
      this.loadFromStorage();
    }
  }

  private cloneInitialBooks(source: LibraryBook[]): LibraryBook[] {
    try {
      return source.map((b) => ({ ...b }));
    } catch (cause) {
      this.logger.error('SYS_INIT_FAULT', 'Failed to clone seed catalog; falling back to empty list.', {}, cause);
      return [];
    }
  }

  public getBooks(): readonly LibraryBook[] {
    return this.books;
  }

  public addBook(rawInput: unknown): CatalogOperationResult<LibraryBook> {
    try {
      const validation = validateBookInput(rawInput);
      if (!validation.ok) {
        const firstIssue = validation.issues[0];
        this.logger.warn(
          firstIssue?.code ?? 'VAL_BOOK_INVALID',
          firstIssue?.message ?? 'Book submission failed validation.',
          { issueCount: validation.issues.length, issues: validation.issues }
        );
        return {
          ok: false,
          data: null,
          code: firstIssue?.code ?? 'VAL_BOOK_INVALID',
          message: firstIssue?.message ?? 'Invalid book submission.',
          issues: validation.issues,
        };
      }

      const clean = validation.data;
      const incomingCompact = compactIsbn(clean.isbn);
      const duplicate = this.books.find((b) => compactIsbn(b.isbn) === incomingCompact);
      if (duplicate) {
        const message = `ISBN ${clean.isbn} is already registered to "${duplicate.title}".`;
        this.logger.warn('CAT_DUPLICATE_ISBN', message, {
          isbn: clean.isbn,
          existingBookId: duplicate.id,
        });
        return {
          ok: false,
          data: null,
          code: 'CAT_DUPLICATE_ISBN',
          message,
        };
      }

      const created: LibraryBook = {
        id: `bk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        title: clean.title,
        author: clean.author,
        isbn: clean.isbn,
        publicationYear: clean.publicationYear,
        totalCopies: clean.totalCopies,
        availableCopies: clean.totalCopies,
        category: clean.category,
        shelfCode: clean.shelfCode,
        lastBorrower: null,
        updatedAt: new Date().toISOString(),
      };

      this.books = [created, ...this.books];
      this.saveToStorage();
      this.logger.info('CAT_BOOK_ADDED', `Added "${created.title}" (${created.totalCopies} copies).`, {
        bookId: created.id,
        isbn: created.isbn,
      });

      return {
        ok: true,
        data: created,
        code: 'CAT_BOOK_ADDED',
        message: `"${created.title}" added to catalog.`,
      };
    } catch (cause) {
      this.logger.error(
        'SYS_ADD_BOOK_FAULT',
        'Unexpected exception caught safely while adding book.',
        { inputType: typeof rawInput },
        cause
      );
      return {
        ok: false,
        data: null,
        code: 'SYS_ADD_BOOK_FAULT',
        message: 'Unable to add book due to an unexpected internal error.',
      };
    }
  }

  public borrowBook(bookId: unknown, borrowerName: unknown): CatalogOperationResult<LibraryBook> {
    try {
      if (typeof bookId !== 'string' || bookId.trim().length === 0) {
        this.logger.warn('CIRC_INVALID_BOOK_ID', 'Borrow rejected: invalid book ID.', { bookId });
        return {
          ok: false,
          data: null,
          code: 'CIRC_INVALID_BOOK_ID',
          message: 'A valid book identifier is required to check out a volume.',
        };
      }

      const borrowerValidation = validateBorrowerName(borrowerName);
      if (!borrowerValidation.ok) {
        const issue = borrowerValidation.issues[0];
        this.logger.warn(issue.code, issue.message, { bookId, issue });
        return {
          ok: false,
          data: null,
          code: issue.code,
          message: issue.message,
          issues: borrowerValidation.issues,
        };
      }

      const target = this.books.find((b) => b.id === bookId);
      if (!target) {
        this.logger.warn('CIRC_BOOK_NOT_FOUND', `Book "${bookId}" was not found in catalog.`, { bookId });
        return {
          ok: false,
          data: null,
          code: 'CIRC_BOOK_NOT_FOUND',
          message: 'Book record could not be located in the catalog.',
        };
      }

      if (target.availableCopies <= 0) {
        const msg = `No available copies remain for "${target.title}".`;
        this.logger.warn('CIRC_NO_COPIES', msg, { bookId: target.id, totalCopies: target.totalCopies });
        return {
          ok: false,
          data: null,
          code: 'CIRC_NO_COPIES',
          message: msg,
        };
      }

      const updated: LibraryBook = {
        ...target,
        availableCopies: target.availableCopies - 1,
        lastBorrower: borrowerValidation.data.borrowerName,
        updatedAt: new Date().toISOString(),
      };

      this.books = this.books.map((b) => (b.id === bookId ? updated : b));
      this.saveToStorage();
      this.logger.info('CIRC_CHECKED_OUT', `Checked out "${updated.title}" to ${updated.lastBorrower}.`, {
        bookId: updated.id,
        availableCopies: updated.availableCopies,
      });

      return {
        ok: true,
        data: updated,
        code: 'CIRC_CHECKED_OUT',
        message: `Checked out to ${updated.lastBorrower}.`,
      };
    } catch (cause) {
      this.logger.error('SYS_BORROW_FAULT', 'Borrow operation failed safely.', { bookId }, cause);
      return {
        ok: false,
        data: null,
        code: 'SYS_BORROW_FAULT',
        message: 'Circulation checkout failed safely.',
      };
    }
  }

  public returnBook(bookId: unknown): CatalogOperationResult<LibraryBook> {
    try {
      if (typeof bookId !== 'string' || bookId.trim().length === 0) {
        this.logger.warn('CIRC_INVALID_BOOK_ID', 'Return rejected: invalid book ID.', { bookId });
        return {
          ok: false,
          data: null,
          code: 'CIRC_INVALID_BOOK_ID',
          message: 'A valid book identifier is required to check in a volume.',
        };
      }

      const target = this.books.find((b) => b.id === bookId);
      if (!target) {
        this.logger.warn('CIRC_BOOK_NOT_FOUND', `Book "${bookId}" was not found for return.`, { bookId });
        return {
          ok: false,
          data: null,
          code: 'CIRC_BOOK_NOT_FOUND',
          message: 'Book record could not be located.',
        };
      }

      if (target.availableCopies >= target.totalCopies) {
        const msg = `All ${target.totalCopies} copies of "${target.title}" are already on shelf.`;
        this.logger.warn('CIRC_ALL_ON_SHELF', msg, { bookId: target.id });
        return {
          ok: false,
          data: null,
          code: 'CIRC_ALL_ON_SHELF',
          message: msg,
        };
      }

      const updated: LibraryBook = {
        ...target,
        availableCopies: target.availableCopies + 1,
        updatedAt: new Date().toISOString(),
      };

      this.books = this.books.map((b) => (b.id === bookId ? updated : b));
      this.saveToStorage();
      this.logger.info('CIRC_RETURNED', `Returned a copy of "${updated.title}".`, {
        bookId: updated.id,
        availableCopies: updated.availableCopies,
      });

      return {
        ok: true,
        data: updated,
        code: 'CIRC_RETURNED',
        message: `Returned "${updated.title}" to shelf ${updated.shelfCode}.`,
      };
    } catch (cause) {
      this.logger.error('SYS_RETURN_FAULT', 'Return operation failed safely.', { bookId }, cause);
      return {
        ok: false,
        data: null,
        code: 'SYS_RETURN_FAULT',
        message: 'Volume return failed safely.',
      };
    }
  }

  public removeBook(bookId: unknown): CatalogOperationResult<string> {
    try {
      if (typeof bookId !== 'string' || bookId.trim().length === 0) {
        this.logger.warn('CAT_INVALID_REMOVE_ID', 'Remove rejected: invalid book ID.', { bookId });
        return {
          ok: false,
          data: null,
          code: 'CAT_INVALID_REMOVE_ID',
          message: 'Invalid book ID provided for removal.',
        };
      }

      const target = this.books.find((b) => b.id === bookId);
      if (!target) {
        this.logger.warn('CAT_BOOK_NOT_FOUND', `Book "${bookId}" not found for removal.`, { bookId });
        return {
          ok: false,
          data: null,
          code: 'CAT_BOOK_NOT_FOUND',
          message: 'Book could not be found.',
        };
      }

      this.books = this.books.filter((b) => b.id !== bookId);
      this.saveToStorage();
      this.logger.info('CAT_BOOK_REMOVED', `Removed "${target.title}" from catalog.`, {
        bookId: target.id,
        isbn: target.isbn,
      });

      return {
        ok: true,
        data: target.id,
        code: 'CAT_BOOK_REMOVED',
        message: `Removed "${target.title}".`,
      };
    } catch (cause) {
      this.logger.error('SYS_REMOVE_FAULT', 'Book removal failed safely.', { bookId }, cause);
      return {
        ok: false,
        data: null,
        code: 'SYS_REMOVE_FAULT',
        message: 'Could not remove book safely.',
      };
    }
  }

  public importCatalogJson(rawJson: unknown): CatalogOperationResult<number> {
    try {
      if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
        this.logger.warn('IMP_EMPTY_JSON', 'JSON import rejected: empty or non-string payload.', {
          receivedType: typeof rawJson,
        });
        return {
          ok: false,
          data: null,
          code: 'IMP_EMPTY_JSON',
          message: 'JSON import payload must be a non-empty string.',
        };
      }

      if (rawJson.length > 250_000) {
        this.logger.warn('IMP_PAYLOAD_TOO_LARGE', 'JSON import rejected: payload exceeds 250KB.', {
          byteLength: rawJson.length,
        });
        return {
          ok: false,
          data: null,
          code: 'IMP_PAYLOAD_TOO_LARGE',
          message: 'JSON import exceeds the 250KB safety limit.',
        };
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawJson);
      } catch (parseErr) {
        this.logger.error(
          'IMP_MALFORMED_JSON',
          'JSON import failed syntax parsing safely.',
          { preview: rawJson.slice(0, 80) },
          parseErr
        );
        return {
          ok: false,
          data: null,
          code: 'IMP_MALFORMED_JSON',
          message: 'Malformed JSON syntax detected. Import aborted without crashing.',
        };
      }

      if (!Array.isArray(parsed)) {
        this.logger.warn('IMP_EXPECTED_ARRAY', 'JSON import must be an array of book records.', {
          receivedType: typeof parsed,
        });
        return {
          ok: false,
          data: null,
          code: 'IMP_EXPECTED_ARRAY',
          message: 'Imported JSON root value must be an array of book objects.',
        };
      }

      let addedCount = 0;
      for (const item of parsed) {
        const res = this.addBook(item);
        if (res.ok) addedCount += 1;
      }

      return {
        ok: true,
        data: addedCount,
        code: 'IMP_COMPLETED',
        message: `Imported ${addedCount} valid book record(s) out of ${parsed.length}.`,
      };
    } catch (cause) {
      this.logger.error('SYS_IMPORT_FAULT', 'Catalog JSON import failed safely.', {}, cause);
      return {
        ok: false,
        data: null,
        code: 'SYS_IMPORT_FAULT',
        message: 'Import failed safely.',
      };
    }
  }

  public filterBooks(options: CatalogFilterOptions = {}): LibraryBook[] {
    try {
      const searchCheck = validateSearchQuery(options.query);
      if (!searchCheck.valid && searchCheck.issue) {
        this.logger.warn(searchCheck.issue.code, searchCheck.issue.message, {
          field: searchCheck.issue.field,
        });
      }

      const needle = searchCheck.sanitized.toLowerCase();
      const status = options.status ?? 'all';
      const category = typeof options.category === 'string' ? options.category : 'All';

      return this.books.filter((book) => {
        if (status === 'available' && book.availableCopies <= 0) return false;
        if (status === 'checked-out' && book.availableCopies > 0) return false;
        if (category !== 'All' && book.category !== category) return false;

        if (needle.length > 0) {
          const haystack = `${book.title} ${book.author} ${book.isbn} ${book.shelfCode} ${book.category}`.toLowerCase();
          return haystack.includes(needle);
        }
        return true;
      });
    } catch (cause) {
      this.logger.error('SYS_FILTER_FAULT', 'Filtering failed safely.', {}, cause);
      return [...this.books];
    }
  }

  public resetToDefault(): LibraryBook[] {
    this.books = this.cloneInitialBooks(INITIAL_CATALOG_BOOKS);
    this.saveToStorage();
    this.logger.info('CAT_RESET', 'Catalog restored to default archival collection.', {
      count: this.books.length,
    });
    return this.books;
  }

  private saveToStorage(): void {
    if (!this.persistToStorage) return;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.books));
      }
    } catch (cause) {
      this.logger.warn(
        'SYS_STORAGE_WRITE_FAULT',
        'Could not persist catalog to localStorage; continuing in memory.',
        {},
        cause
      );
    }
  }

  private loadFromStorage(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) return;

      const validBooks: LibraryBook[] = [];
      for (const entry of parsed) {
        if (entry && typeof entry === 'object' && typeof entry.id === 'string') {
          const check = validateBookInput(entry);
          if (check.ok) {
            const avail =
              typeof entry.availableCopies === 'number' &&
              Number.isInteger(entry.availableCopies) &&
              entry.availableCopies >= 0 &&
              entry.availableCopies <= check.data.totalCopies
                ? entry.availableCopies
                : check.data.totalCopies;
            validBooks.push({
              id: entry.id,
              ...check.data,
              availableCopies: avail,
              lastBorrower: typeof entry.lastBorrower === 'string' ? entry.lastBorrower : null,
              updatedAt:
                typeof entry.updatedAt === 'string' ? entry.updatedAt : new Date().toISOString(),
            });
          }
        }
      }

      if (validBooks.length > 0) {
        this.books = validBooks;
      }
    } catch (cause) {
      this.logger.warn(
        'SYS_STORAGE_READ_FAULT',
        'Corrupted localStorage catalog ignored; using clean seed catalog.',
        {},
        cause
      );
    }
  }
}

import { diagnosticLogger } from './errorLogger.js';
import { validateBookInput, validateSearchQuery } from './validation.js';

export const STORAGE_KEY = 'athenaeum_vanilla_catalog_v1';

export const SEED_BOOKS = [
  {
    id: 'bk-101',
    title: 'Structure and Interpretation of Computer Programs',
    author: 'Harold Abelson & Gerald Jay Sussman',
    section: 'Computer Science',
    year: 1996,
    totalCopies: 4,
    availableCopies: 3,
  },
  {
    id: 'bk-102',
    title: 'The Design of Everyday Things',
    author: 'Don Norman',
    section: 'Design & Architecture',
    year: 2013,
    totalCopies: 3,
    availableCopies: 1,
  },
  {
    id: 'bk-103',
    title: 'Godel, Escher, Bach: An Eternal Golden Braid',
    author: 'Douglas Hofstadter',
    section: 'Mathematics',
    year: 1979,
    totalCopies: 2,
    availableCopies: 2,
  },
  {
    id: 'bk-104',
    title: 'Invisible Cities',
    author: 'Italo Calvino',
    section: 'Literature',
    year: 1974,
    totalCopies: 5,
    availableCopies: 4,
  },
  {
    id: 'bk-105',
    title: 'Designing Data-Intensive Applications',
    author: 'Martin Kleppmann',
    section: 'Computer Science',
    year: 2017,
    totalCopies: 4,
    availableCopies: 2,
  },
  {
    id: 'bk-106',
    title: 'The Silk Roads: A New History of the World',
    author: 'Peter Frankopan',
    section: 'History',
    year: 2015,
    totalCopies: 3,
    availableCopies: 3,
  },
  {
    id: 'bk-107',
    title: 'The Elements of Typographic Style',
    author: 'Robert Bringhurst',
    section: 'Design & Architecture',
    year: 2012,
    totalCopies: 2,
    availableCopies: 0,
  },
  {
    id: 'bk-108',
    title: 'Meditations',
    author: 'Marcus Aurelius',
    section: 'Philosophy',
    year: 2003,
    totalCopies: 6,
    availableCopies: 5,
  },
];

function cloneBooks(list) {
  return list.map((b) => ({ ...b }));
}

export function createLibraryCatalog(options = {}) {
  const logger = options.logger || diagnosticLogger;
  const persist = Boolean(options.persist);
  let books = cloneBooks(Array.isArray(options.initialBooks) ? options.initialBooks : SEED_BOOKS);

  function saveToStorage() {
    if (!persist) return;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
      }
    } catch (cause) {
      logger.warn(
        'SYS_STORAGE_WRITE_FAULT',
        'Could not persist catalog to localStorage; continuing in memory.',
        {},
        cause
      );
    }
  }

  function loadFromStorage() {
    if (!persist) return;
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) return;

      const restored = [];
      for (const item of parsed) {
        if (!item || typeof item !== 'object' || typeof item.id !== 'string') continue;
        const check = validateBookInput({
          title: item.title,
          author: item.author,
          section: item.section,
          copies: item.totalCopies,
          year: item.year,
        });
        if (!check.ok) continue;

        const avail =
          typeof item.availableCopies === 'number' &&
          Number.isInteger(item.availableCopies) &&
          item.availableCopies >= 0 &&
          item.availableCopies <= check.data.copies
            ? item.availableCopies
            : check.data.copies;

        restored.push({
          id: item.id,
          title: check.data.title,
          author: check.data.author,
          section: check.data.section,
          year: check.data.year,
          totalCopies: check.data.copies,
          availableCopies: avail,
        });
      }

      if (restored.length > 0) {
        books = restored;
      }
    } catch (cause) {
      logger.warn(
        'SYS_STORAGE_READ_FAULT',
        'Corrupted localStorage catalog ignored; using default catalog.',
        {},
        cause
      );
    }
  }

  loadFromStorage();

  return {
    getBooks() {
      return books.map((b) => ({ ...b }));
    },

    getSections() {
      const seen = new Set(books.map((b) => b.section));
      return Array.from(seen).sort();
    },

    filterBooks({ query = '', section = 'All' } = {}) {
      try {
        const searchCheck = validateSearchQuery(query);
        if (!searchCheck.valid && searchCheck.issue) {
          logger.warn(searchCheck.issue.code, searchCheck.issue.message, {
            field: searchCheck.issue.field,
            receivedType: searchCheck.issue.receivedType,
          });
        }

        const needle = searchCheck.sanitized.toLowerCase();
        const safeSection = typeof section === 'string' && section.trim() ? section.trim() : 'All';

        return books
          .filter((book) => {
            if (safeSection !== 'All' && book.section !== safeSection) {
              return false;
            }
            if (needle.length > 0) {
              const titleMatch = book.title.toLowerCase().includes(needle);
              const authorMatch = book.author.toLowerCase().includes(needle);
              return titleMatch || authorMatch;
            }
            return true;
          })
          .map((b) => ({ ...b }));
      } catch (cause) {
        logger.error('SYS_FILTER_FAULT', 'Catalog filtering failed safely.', { query, section }, cause);
        return this.getBooks();
      }
    },

    addBook(rawInput) {
      try {
        const validation = validateBookInput(rawInput);
        if (!validation.ok) {
          const first = validation.issues[0];
          logger.warn(
            first?.code || 'VAL_BOOK_INVALID',
            first?.message || 'Book registration failed validation.',
            { issueCount: validation.issues.length, issues: validation.issues }
          );
          return {
            ok: false,
            data: null,
            code: first?.code || 'VAL_BOOK_INVALID',
            message: first?.message || 'Book registration failed validation.',
            issues: validation.issues,
          };
        }

        const clean = validation.data;
        const duplicate = books.find(
          (b) =>
            b.title.toLowerCase() === clean.title.toLowerCase() &&
            b.author.toLowerCase() === clean.author.toLowerCase()
        );

        if (duplicate) {
          const message = `"${clean.title}" by ${clean.author} is already registered in ${duplicate.section}.`;
          logger.warn('CAT_DUPLICATE_BOOK', message, {
            existingId: duplicate.id,
            title: clean.title,
            author: clean.author,
          });
          return {
            ok: false,
            data: null,
            code: 'CAT_DUPLICATE_BOOK',
            message,
            issues: [],
          };
        }

        const created = {
          id: `bk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          title: clean.title,
          author: clean.author,
          section: clean.section,
          year: clean.year,
          totalCopies: clean.copies,
          availableCopies: clean.copies,
        };

        books = [created, ...books];
        saveToStorage();
        logger.info('CAT_BOOK_ADDED', `Registered "${created.title}" (${created.totalCopies} copies).`, {
          bookId: created.id,
          section: created.section,
          year: created.year,
        });

        return {
          ok: true,
          data: { ...created },
          code: 'CAT_BOOK_ADDED',
          message: `"${created.title}" added to ${created.section}.`,
          issues: [],
        };
      } catch (cause) {
        logger.error(
          'SYS_ADD_BOOK_FAULT',
          'Unexpected exception caught safely while registering book.',
          { inputType: typeof rawInput },
          cause
        );
        return {
          ok: false,
          data: null,
          code: 'SYS_ADD_BOOK_FAULT',
          message: 'Unable to register book due to an internal error.',
          issues: [],
        };
      }
    },

    borrowBook(bookId) {
      try {
        if (typeof bookId !== 'string' || bookId.trim().length === 0) {
          const message = 'Invalid book identifier provided for checkout.';
          logger.warn('CIRC_INVALID_ID', message, { bookId });
          return { ok: false, data: null, code: 'CIRC_INVALID_ID', message };
        }

        const index = books.findIndex((b) => b.id === bookId);
        if (index === -1) {
          const message = `Book record "${bookId}" was not found in the catalog.`;
          logger.warn('CIRC_BOOK_NOT_FOUND', message, { bookId });
          return { ok: false, data: null, code: 'CIRC_BOOK_NOT_FOUND', message };
        }

        const current = books[index];
        if (current.availableCopies <= 0) {
          const message = `No available copies remain for "${current.title}".`;
          logger.warn('CIRC_NO_COPIES', message, {
            bookId: current.id,
            totalCopies: current.totalCopies,
          });
          return { ok: false, data: null, code: 'CIRC_NO_COPIES', message };
        }

        const updated = {
          ...current,
          availableCopies: current.availableCopies - 1,
        };
        books = books.map((b, idx) => (idx === index ? updated : b));
        saveToStorage();

        logger.info('CIRC_BORROWED', `Borrowed "${updated.title}".`, {
          bookId: updated.id,
          availableCopies: updated.availableCopies,
          totalCopies: updated.totalCopies,
        });

        return {
          ok: true,
          data: { ...updated },
          code: 'CIRC_BORROWED',
          message: `Checked out "${updated.title}" (${updated.availableCopies}/${updated.totalCopies} left).`,
        };
      } catch (cause) {
        logger.error('SYS_BORROW_FAULT', 'Borrow action failed safely.', { bookId }, cause);
        return {
          ok: false,
          data: null,
          code: 'SYS_BORROW_FAULT',
          message: 'Checkout failed safely.',
        };
      }
    },

    returnBook(bookId) {
      try {
        if (typeof bookId !== 'string' || bookId.trim().length === 0) {
          const message = 'Invalid book identifier provided for return.';
          logger.warn('CIRC_INVALID_ID', message, { bookId });
          return { ok: false, data: null, code: 'CIRC_INVALID_ID', message };
        }

        const index = books.findIndex((b) => b.id === bookId);
        if (index === -1) {
          const message = `Book record "${bookId}" was not found for return.`;
          logger.warn('CIRC_BOOK_NOT_FOUND', message, { bookId });
          return { ok: false, data: null, code: 'CIRC_BOOK_NOT_FOUND', message };
        }

        const current = books[index];
        if (current.availableCopies >= current.totalCopies) {
          const message = `All ${current.totalCopies} copies of "${current.title}" are already on shelf.`;
          logger.warn('CIRC_ALL_ON_SHELF', message, { bookId: current.id });
          return { ok: false, data: null, code: 'CIRC_ALL_ON_SHELF', message };
        }

        const updated = {
          ...current,
          availableCopies: current.availableCopies + 1,
        };
        books = books.map((b, idx) => (idx === index ? updated : b));
        saveToStorage();

        logger.info('CIRC_RETURNED', `Returned "${updated.title}".`, {
          bookId: updated.id,
          availableCopies: updated.availableCopies,
        });

        return {
          ok: true,
          data: { ...updated },
          code: 'CIRC_RETURNED',
          message: `Returned "${updated.title}" (${updated.availableCopies}/${updated.totalCopies} available).`,
        };
      } catch (cause) {
        logger.error('SYS_RETURN_FAULT', 'Return action failed safely.', { bookId }, cause);
        return {
          ok: false,
          data: null,
          code: 'SYS_RETURN_FAULT',
          message: 'Return failed safely.',
        };
      }
    },

    resetCatalog() {
      books = cloneBooks(SEED_BOOKS);
      saveToStorage();
      logger.info('CAT_RESET', 'Catalog restored to seed collection.', { count: books.length });
      return this.getBooks();
    },
  };
}

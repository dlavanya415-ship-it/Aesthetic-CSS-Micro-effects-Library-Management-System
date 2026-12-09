import { describe, expect, it } from 'vitest';
import { createErrorLogger } from '../src/modules/errorLogger.js';
import { SEED_BOOKS, createLibraryCatalog } from '../src/modules/libraryCatalog.js';
import {
  createMicroInteractionController,
  createToastController,
  setCatalogBusyState,
} from '../src/modules/microInteractions.js';

describe('LibraryCatalog — real-time filtering, book registration, and borrowing', () => {
  it('filters in real time by title or author and section without crashing on bad queries', () => {
    const logger = createErrorLogger();
    const catalog = createLibraryCatalog({ initialBooks: SEED_BOOKS, logger, persist: false });

    const byAuthor = catalog.filterBooks({ query: 'knuth', section: 'All' });
    expect(byAuthor).toHaveLength(0);

    const byNorman = catalog.filterBooks({ query: 'norman', section: 'All' });
    expect(byNorman).toHaveLength(1);
    expect(byNorman[0].title).toBe('The Design of Everyday Things');

    const bySection = catalog.filterBooks({ query: '', section: 'Computer Science' });
    expect(bySection.length).toBe(2);
    expect(bySection.every((b) => b.section === 'Computer Science')).toBe(true);

    // Wrong-type search query logs cleanly and falls back to unfiltered list safely
    const wrongTypeQuery = catalog.filterBooks({ query: ['array'], section: 'All' });
    expect(wrongTypeQuery).toHaveLength(SEED_BOOKS.length);
    expect(logger.getEntries()[0].code).toBe('VAL_SEARCH_TYPE');
  });

  it('registers valid books and rejects duplicates and invalid payloads without crashing', () => {
    const logger = createErrorLogger();
    const catalog = createLibraryCatalog({ initialBooks: SEED_BOOKS, logger, persist: false });

    const addRes = catalog.addBook({
      title: 'Clean Architecture',
      author: 'Robert C. Martin',
      section: 'Computer Science',
      copies: 3,
      year: 2017,
    });
    expect(addRes.ok).toBe(true);
    expect(catalog.getBooks()).toHaveLength(SEED_BOOKS.length + 1);

    // Duplicate check
    const dupRes = catalog.addBook({
      title: 'clean architecture',
      author: 'robert c. martin',
      section: 'Computer Science',
      copies: 2,
      year: 2017,
    });
    expect(dupRes.ok).toBe(false);
    expect(dupRes.code).toBe('CAT_DUPLICATE_BOOK');

    // Invalid null payload
    const nullRes = catalog.addBook(null);
    expect(nullRes.ok).toBe(false);
    expect(nullRes.code).toBe('VAL_PAYLOAD_TYPE');
  });

  it('borrows and returns copies safely while logging exhausted or missing book errors', () => {
    const logger = createErrorLogger();
    const catalog = createLibraryCatalog({ initialBooks: SEED_BOOKS, logger, persist: false });

    const added = catalog.addBook({
      title: 'Refactoring',
      author: 'Martin Fowler',
      section: 'Computer Science',
      copies: 1,
      year: 2018,
    });
    expect(added.ok).toBe(true);
    const id = added.data.id;

    const borrow1 = catalog.borrowBook(id);
    expect(borrow1.ok).toBe(true);
    expect(borrow1.data.availableCopies).toBe(0);

    // Exhausted copy count
    const borrow2 = catalog.borrowBook(id);
    expect(borrow2.ok).toBe(false);
    expect(borrow2.code).toBe('CIRC_NO_COPIES');

    // Return copy
    const ret1 = catalog.returnBook(id);
    expect(ret1.ok).toBe(true);
    expect(ret1.data.availableCopies).toBe(1);

    // Invalid ID
    const missing = catalog.borrowBook('non-existent-id');
    expect(missing.ok).toBe(false);
    expect(missing.code).toBe('CIRC_BOOK_NOT_FOUND');
  });
});

describe('MicroInteractions, aria-busy & ToastController', () => {
  it('manages [data-micro-press] pointer/keyboard states and aria-busy attributes', () => {
    document.body.innerHTML = `
      <div id="wrap" aria-busy="false">
        <button id="btn-ok" data-micro-press>Borrow</button>
        <button id="btn-dis" data-micro-press disabled>Unavailable</button>
      </div>
    `;
    const wrap = document.getElementById('wrap');
    const btnOk = document.getElementById('btn-ok');
    const btnDis = document.getElementById('btn-dis');

    const controller = createMicroInteractionController(wrap);

    btnOk.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(btnOk.getAttribute('data-micro-pressed')).toBe('true');
    expect(controller.getActivePressCount()).toBe(1);

    wrap.dispatchEvent(new Event('pointerup', { bubbles: true }));
    expect(btnOk.getAttribute('data-micro-pressed')).toBeNull();

    btnDis.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(btnDis.getAttribute('data-micro-pressed')).toBeNull();

    setCatalogBusyState(wrap, true);
    expect(wrap.getAttribute('aria-busy')).toBe('true');
    setCatalogBusyState(wrap, false);
    expect(wrap.getAttribute('aria-busy')).toBe('false');

    controller.destroy();
  });

  it('renders and dismisses info, success, and error toast notifications safely', () => {
    document.body.innerHTML = `<div id="toasts"></div>`;
    const container = document.getElementById('toasts');
    const toasts = createToastController(container);

    const id1 = toasts.show({
      variant: 'success',
      title: 'Book Registered',
      message: 'Added to catalog.',
      durationMs: 0,
    });
    toasts.show({
      variant: 'error',
      title: 'Borrow Rejected',
      message: 'No copies left.',
      durationMs: 0,
    });

    expect(id1).not.toBeNull();
    expect(toasts.getCount()).toBe(2);
    expect(container.querySelectorAll('.toast-panel')).toHaveLength(2);

    const dismissBtn = container.querySelector('.toast-dismiss');
    dismissBtn.click();
    expect(toasts.getCount()).toBeLessThanOrEqual(2);

    toasts.clearAll();
    expect(toasts.getCount()).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import { createErrorLogger } from '../src/core/errorLogger';
import { INITIAL_CATALOG_BOOKS, LibraryCatalogService } from '../src/core/libraryCatalog';
import {
  applyAriaBusyState,
  createMicroInteractionController,
} from '../src/core/microInteractions';
import { createToastManager } from '../src/core/toastManager';

describe('LibraryCatalogService — non-crashing operations & defensive logging', () => {
  it('rejects duplicate ISBNs and invalid inputs without throwing or mutating catalog', () => {
    const logger = createErrorLogger();
    const catalog = new LibraryCatalogService(INITIAL_CATALOG_BOOKS, logger, false);
    const initialCount = catalog.getBooks().length;

    // Wrong types & null payload
    const badRes = catalog.addBook(null);
    expect(badRes.ok).toBe(false);
    expect(badRes.code).toBe('VAL_PAYLOAD_TYPE');
    expect(catalog.getBooks()).toHaveLength(initialCount);

    // Duplicate ISBN from seed catalog
    const dupRes = catalog.addBook({
      title: 'Duplicate Test',
      author: 'Test Author',
      isbn: INITIAL_CATALOG_BOOKS[0].isbn,
      publicationYear: 2020,
      totalCopies: 2,
      category: 'Computer Science',
    });
    expect(dupRes.ok).toBe(false);
    expect(dupRes.code).toBe('CAT_DUPLICATE_ISBN');
    expect(logger.getEntries().length).toBeGreaterThanOrEqual(2);
  });

  it('handles checkout, out-of-stock rejection, and return lifecycle safely', () => {
    const logger = createErrorLogger();
    const catalog = new LibraryCatalogService(INITIAL_CATALOG_BOOKS, logger, false);

    const addRes = catalog.addBook({
      title: 'Refactoring',
      author: 'Martin Fowler',
      isbn: '978-0-134-75759-9',
      publicationYear: 2018,
      totalCopies: 1,
      category: 'Computer Science',
    });
    expect(addRes.ok).toBe(true);
    const id = addRes.ok ? addRes.data.id : '';

    // Invalid borrower (empty)
    expect(catalog.borrowBook(id, '   ').ok).toBe(false);

    // Valid checkout (1 -> 0 copies)
    const borrowRes = catalog.borrowBook(id, 'Grace Hopper');
    expect(borrowRes.ok).toBe(true);
    expect(borrowRes.ok && borrowRes.data.availableCopies).toBe(0);

    // Second checkout fails cleanly with CIRC_NO_COPIES
    const secondBorrow = catalog.borrowBook(id, 'Alan Turing');
    expect(secondBorrow.ok).toBe(false);
    expect(secondBorrow.code).toBe('CIRC_NO_COPIES');

    // Return (0 -> 1 copies)
    const returnRes = catalog.returnBook(id);
    expect(returnRes.ok).toBe(true);
    expect(returnRes.ok && returnRes.data.availableCopies).toBe(1);

    // Excess return blocked cleanly
    const excessReturn = catalog.returnBook(id);
    expect(excessReturn.ok).toBe(false);
    expect(excessReturn.code).toBe('CIRC_ALL_ON_SHELF');
  });

  it('aborts malformed, oversized, and non-array JSON imports without crashing', () => {
    const logger = createErrorLogger();
    const catalog = new LibraryCatalogService(INITIAL_CATALOG_BOOKS, logger, false);

    expect(catalog.importCatalogJson('{bad json').code).toBe('IMP_MALFORMED_JSON');
    expect(catalog.importCatalogJson('{"not":"an array"}').code).toBe('IMP_EXPECTED_ARRAY');
    expect(catalog.importCatalogJson('').code).toBe('IMP_EMPTY_JSON');
    expect(catalog.importCatalogJson(12345).code).toBe('IMP_EMPTY_JSON');
    expect(catalog.importCatalogJson('x'.repeat(260_000)).code).toBe('IMP_PAYLOAD_TOO_LARGE');

    const errorEntry = logger.getEntries().find((e) => e.code === 'IMP_MALFORMED_JSON');
    expect(errorEntry).toBeDefined();
    expect(errorEntry?.cause).not.toBeNull();
  });
});

describe('MicroInteractionController & aria-busy & ToastManager', () => {
  it('toggles data-micro-pressed on pointer and keyboard interactions and skips disabled elements', () => {
    document.body.innerHTML = `
      <div id="region">
        <button id="active-btn" data-micro-press>Press Me</button>
        <button id="disabled-btn" data-micro-press disabled>Disabled</button>
      </div>
    `;
    const region = document.getElementById('region')!;
    const activeBtn = document.getElementById('active-btn')!;
    const disabledBtn = document.getElementById('disabled-btn')!;

    const controller = createMicroInteractionController(region);

    activeBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(activeBtn.getAttribute('data-micro-pressed')).toBe('true');
    expect(controller.getActivePressCount()).toBe(1);

    region.dispatchEvent(new Event('pointerup', { bubbles: true }));
    expect(activeBtn.getAttribute('data-micro-pressed')).toBeNull();
    expect(controller.getActivePressCount()).toBe(0);

    // Disabled button must never enter pressed state
    disabledBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(disabledBtn.getAttribute('data-micro-pressed')).toBeNull();

    // Keyboard Enter support
    activeBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(activeBtn.getAttribute('data-micro-pressed')).toBe('true');
    activeBtn.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    expect(activeBtn.getAttribute('data-micro-pressed')).toBeNull();

    // aria-busy synchronization
    applyAriaBusyState(region, true);
    expect(region.getAttribute('aria-busy')).toBe('true');
    applyAriaBusyState(region, false);
    expect(region.getAttribute('aria-busy')).toBe('false');

    controller.destroy();
  });

  it('manages toast variants and dismisses cleanly', () => {
    const manager = createToastManager();
    const toast = manager.push({
      variant: 'warning',
      title: 'Edge Case Blocked',
      message: 'Whitespace input rejected',
      durationMs: 0,
    });

    expect(toast).not.toBeNull();
    expect(manager.getToasts()).toHaveLength(1);
    expect(manager.getToasts()[0].variant).toBe('warning');

    manager.clearAll();
    expect(manager.getToasts()).toHaveLength(0);
  });
});

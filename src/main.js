import { diagnosticLogger } from './modules/errorLogger.js';
import { createLibraryCatalog } from './modules/libraryCatalog.js';
import {
  createMicroInteractionController,
  createToastController,
  setCatalogBusyState,
} from './modules/microInteractions.js';
import { LIBRARY_SECTIONS, parseStrictFormInteger } from './modules/validation.js';

export function bootstrapLibraryApp(doc = document) {
  const catalog = createLibraryCatalog({ persist: true, logger: diagnosticLogger });

  const searchInput = doc.getElementById('search-input');
  const sectionFilter = doc.getElementById('section-filter');
  const catalogGrid = doc.getElementById('catalog-grid');
  const catalogCount = doc.getElementById('catalog-count');

  const metricTitles = doc.getElementById('metric-titles');
  const metricAvailable = doc.getElementById('metric-available');
  const metricBorrowed = doc.getElementById('metric-borrowed');
  const metricLogs = doc.getElementById('metric-logs');

  const refreshBtn = doc.getElementById('refresh-catalog-btn');
  const restoreBtn = doc.getElementById('restore-catalog-btn');
  const registerForm = doc.getElementById('register-book-form');
  const resetFormBtn = doc.getElementById('reset-form-btn');
  const bookSectionSelect = doc.getElementById('book-section');

  const logList = doc.getElementById('diagnostic-log-list');
  const clearLogBtn = doc.getElementById('clear-log-btn');
  const toastViewport = doc.getElementById('toast-viewport');

  const microController = createMicroInteractionController(doc);
  const toasts = createToastController(toastViewport);

  let isRefreshing = false;
  let refreshTimer = null;

  function populateSectionControls() {
    if (sectionFilter) {
      const currentVal = sectionFilter.value || 'All';
      sectionFilter.innerHTML = '';
      const allOpt = doc.createElement('option');
      allOpt.value = 'All';
      allOpt.textContent = 'All Sections';
      sectionFilter.appendChild(allOpt);

      const combined = new Set([...LIBRARY_SECTIONS, ...catalog.getSections()]);
      for (const section of Array.from(combined).sort()) {
        const opt = doc.createElement('option');
        opt.value = section;
        opt.textContent = section;
        sectionFilter.appendChild(opt);
      }
      sectionFilter.value = Array.from(combined).includes(currentVal) ? currentVal : 'All';
    }

    if (bookSectionSelect && bookSectionSelect.options.length === 0) {
      for (const section of LIBRARY_SECTIONS) {
        const opt = doc.createElement('option');
        opt.value = section;
        opt.textContent = section;
        bookSectionSelect.appendChild(opt);
      }
    }
  }

  function updateMetrics(logCount) {
    const allBooks = catalog.getBooks();
    let totalCopies = 0;
    let availableCopies = 0;
    for (const book of allBooks) {
      totalCopies += book.totalCopies;
      availableCopies += book.availableCopies;
    }

    if (metricTitles) metricTitles.textContent = String(allBooks.length);
    if (metricAvailable) metricAvailable.textContent = String(availableCopies);
    if (metricBorrowed) metricBorrowed.textContent = String(Math.max(0, totalCopies - availableCopies));
    if (metricLogs && typeof logCount === 'number') {
      metricLogs.textContent = String(logCount);
    }
  }

  function renderSkeletons(count = 6) {
    if (!catalogGrid) return;
    catalogGrid.innerHTML = '';
    for (let i = 0; i < count; i += 1) {
      const card = doc.createElement('div');
      card.className = 'skeleton-card';
      card.setAttribute('aria-hidden', 'true');

      const top = doc.createElement('div');
      const l1 = doc.createElement('div');
      l1.className = 'skeleton-line skeleton-line--sm';
      const l2 = doc.createElement('div');
      l2.className = 'skeleton-line skeleton-line--title';
      const l3 = doc.createElement('div');
      l3.className = 'skeleton-line skeleton-line--author';
      top.append(l1, l2, l3);

      const bottom = doc.createElement('div');
      const l4 = doc.createElement('div');
      l4.className = 'skeleton-line skeleton-line--btn';
      bottom.appendChild(l4);

      card.append(top, bottom);
      catalogGrid.appendChild(card);
    }
  }

  function renderCatalog() {
    if (!catalogGrid) return;
    if (isRefreshing) {
      setCatalogBusyState(catalogGrid, true);
      if (catalogCount) catalogCount.textContent = 'Refreshing catalog...';
      renderSkeletons(6);
      return;
    }

    setCatalogBusyState(catalogGrid, false);
    const allBooks = catalog.getBooks();
    const filtered = catalog.filterBooks({
      query: searchInput ? searchInput.value : '',
      section: sectionFilter ? sectionFilter.value : 'All',
    });

    if (catalogCount) {
      catalogCount.textContent = `${filtered.length} of ${allBooks.length} titles displayed`;
    }

    catalogGrid.innerHTML = '';

    if (filtered.length === 0) {
      const empty = doc.createElement('div');
      empty.className = 'empty-state';

      const title = doc.createElement('p');
      title.className = 'empty-state-title';
      title.textContent = 'No matching books found';

      const desc = doc.createElement('p');
      desc.className = 'empty-state-desc';
      desc.textContent = 'Adjust your search query or section filter to view holdings.';

      const resetFiltersBtn = doc.createElement('button');
      resetFiltersBtn.type = 'button';
      resetFiltersBtn.className = 'btn btn-secondary empty-state-btn';
      resetFiltersBtn.setAttribute('data-micro-press', '');
      resetFiltersBtn.textContent = 'Reset Filters';
      resetFiltersBtn.addEventListener('click', () => {
        if (searchInput) searchInput.value = '';
        if (sectionFilter) sectionFilter.value = 'All';
        renderCatalog();
      });

      empty.append(title, desc, resetFiltersBtn);
      catalogGrid.appendChild(empty);
      return;
    }

    for (const book of filtered) {
      const card = doc.createElement('article');
      card.className = 'book-card';

      const top = doc.createElement('div');

      const metaRow = doc.createElement('div');
      metaRow.className = 'book-meta-row';

      const sectionSpan = doc.createElement('span');
      sectionSpan.className = 'book-section';
      sectionSpan.textContent = book.section;

      const yearSpan = doc.createElement('span');
      yearSpan.className = 'book-year tabular-nums';
      yearSpan.textContent = String(book.year);

      metaRow.append(sectionSpan, yearSpan);

      const titleEl = doc.createElement('h3');
      titleEl.className = 'book-title';
      titleEl.textContent = book.title;

      const authorEl = doc.createElement('p');
      authorEl.className = 'book-author';
      authorEl.textContent = book.author;

      top.append(metaRow, titleEl, authorEl);

      const footer = doc.createElement('div');
      footer.className = 'book-footer';

      const availabilityRow = doc.createElement('div');
      availabilityRow.className = 'book-availability-row';

      const isAvailable = book.availableCopies > 0;
      const statusSpan = doc.createElement('span');
      statusSpan.className = `availability-status ${
        isAvailable ? 'availability-status--available' : 'availability-status--exhausted'
      }`;
      statusSpan.textContent = isAvailable ? 'Available' : 'Checked out';

      const copiesSpan = doc.createElement('span');
      copiesSpan.className = 'copy-counter tabular-nums';
      copiesSpan.textContent = `${book.availableCopies} / ${book.totalCopies} copies`;

      availabilityRow.append(statusSpan, copiesSpan);

      const track = doc.createElement('div');
      track.className = 'availability-track';
      track.setAttribute('aria-hidden', 'true');

      const fill = doc.createElement('div');
      const pct =
        book.totalCopies > 0 ? Math.round((book.availableCopies / book.totalCopies) * 100) : 0;
      fill.className = `availability-fill ${isAvailable ? '' : 'availability-fill--exhausted'}`;
      fill.style.width = `${pct}%`;
      track.appendChild(fill);

      const actions = doc.createElement('div');
      actions.className = 'book-actions';

      const borrowBtn = doc.createElement('button');
      borrowBtn.type = 'button';
      borrowBtn.className = 'btn btn-dark btn-sm btn-borrow';
      borrowBtn.setAttribute('data-micro-press', '');
      borrowBtn.disabled = !isAvailable;
      borrowBtn.textContent = isAvailable ? 'Borrow' : 'Unavailable';
      borrowBtn.addEventListener('click', () => {
        const res = catalog.borrowBook(book.id);
        updateMetrics();
        renderCatalog();
        toasts.show({
          variant: res.ok ? 'success' : 'error',
          title: res.ok ? 'Book Borrowed' : 'Borrow Rejected',
          message: res.message,
          code: res.code,
        });
      });

      const returnBtn = doc.createElement('button');
      returnBtn.type = 'button';
      returnBtn.className = 'btn btn-secondary btn-sm';
      returnBtn.setAttribute('data-micro-press', '');
      returnBtn.disabled = book.availableCopies >= book.totalCopies;
      returnBtn.textContent = 'Return';
      returnBtn.addEventListener('click', () => {
        const res = catalog.returnBook(book.id);
        updateMetrics();
        renderCatalog();
        toasts.show({
          variant: res.ok ? 'info' : 'error',
          title: res.ok ? 'Copy Returned' : 'Return Notice',
          message: res.message,
          code: res.code,
        });
      });

      actions.append(borrowBtn, returnBtn);
      footer.append(availabilityRow, track, actions);

      card.append(top, footer);
      catalogGrid.appendChild(card);
    }
  }

  function renderDiagnosticLogs(entries) {
    updateMetrics(entries.length);
    if (clearLogBtn) {
      clearLogBtn.disabled = entries.length === 0;
    }
    if (!logList) return;

    logList.innerHTML = '';
    if (entries.length === 0) {
      const empty = doc.createElement('p');
      empty.className = 'log-empty';
      empty.textContent = 'No diagnostic entries recorded.';
      logList.appendChild(empty);
      return;
    }

    for (const entry of entries) {
      const row = doc.createElement('div');
      row.className = 'log-entry';

      const head = doc.createElement('div');
      head.className = 'log-entry-head';

      const timeEl = doc.createElement('span');
      timeEl.className = 'log-time tabular-nums';
      timeEl.textContent = entry.timestamp.slice(11, 23);

      const levelEl = doc.createElement('span');
      levelEl.className = `log-level log-level--${entry.level}`;
      levelEl.textContent = entry.level;

      const codeEl = doc.createElement('span');
      codeEl.className = 'log-code';
      codeEl.textContent = entry.code;

      head.append(timeEl, levelEl, codeEl);

      const msgEl = doc.createElement('p');
      msgEl.className = 'log-message';
      msgEl.textContent = entry.message;

      row.append(head, msgEl);

      if (entry.context && Object.keys(entry.context).length > 0) {
        const ctxEl = doc.createElement('pre');
        ctxEl.className = 'log-context';
        ctxEl.textContent = JSON.stringify(entry.context);
        row.appendChild(ctxEl);
      }

      if (entry.cause) {
        const causeEl = doc.createElement('p');
        causeEl.className = 'log-cause';
        causeEl.textContent = `Cause (${entry.cause.type}${
          entry.cause.name ? `/${entry.cause.name}` : ''
        }): ${entry.cause.message}`;
        row.appendChild(causeEl);
      }

      logList.appendChild(row);
    }
  }

  function clearFieldErrors() {
    const fields = ['title', 'author', 'section', 'copies', 'year'];
    for (const field of fields) {
      const inputEl = doc.getElementById(`book-${field}`);
      const errEl = doc.getElementById(`error-${field}`);
      if (inputEl) inputEl.removeAttribute('aria-invalid');
      if (errEl) {
        errEl.hidden = true;
        errEl.textContent = '';
      }
    }
  }

  function showFieldErrors(issues) {
    clearFieldErrors();
    for (const issue of issues) {
      const inputEl = doc.getElementById(`book-${issue.field}`);
      const errEl = doc.getElementById(`error-${issue.field}`);
      if (inputEl) inputEl.setAttribute('aria-invalid', 'true');
      if (errEl && errEl.hidden) {
        errEl.hidden = false;
        errEl.textContent = `[${issue.code}] ${issue.message}`;
      }
    }
  }

  function triggerCatalogRefresh(actionFn, toastTitle) {
    if (refreshTimer !== null) {
      clearTimeout(refreshTimer);
    }
    isRefreshing = true;
    if (refreshBtn) refreshBtn.disabled = true;
    renderCatalog();

    refreshTimer = setTimeout(() => {
      if (typeof actionFn === 'function') actionFn();
      isRefreshing = false;
      if (refreshBtn) refreshBtn.disabled = false;
      populateSectionControls();
      updateMetrics();
      renderCatalog();

      if (toastTitle) {
        toasts.show({
          variant: 'info',
          title: toastTitle,
          message: `${catalog.getBooks().length} catalog records synchronized.`,
          code: 'CAT_REFRESHED',
        });
      }
    }, 520);
  }

  if (searchInput) {
    searchInput.addEventListener('input', () => renderCatalog());
  }

  if (sectionFilter) {
    sectionFilter.addEventListener('change', () => renderCatalog());
  }

  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => {
      diagnosticLogger.info('CAT_REFRESH', 'Catalog refresh triggered.');
      triggerCatalogRefresh(null, 'Catalog Refreshed');
    });
  }

  if (restoreBtn) {
    restoreBtn.addEventListener('click', () => {
      triggerCatalogRefresh(() => {
        catalog.resetCatalog();
        if (searchInput) searchInput.value = '';
        if (sectionFilter) sectionFilter.value = 'All';
      }, 'Default Catalog Restored');
    });
  }

  if (registerForm) {
    registerForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const formData = new FormData(registerForm);
      const payload = {
        title: formData.get('title') ?? '',
        author: formData.get('author') ?? '',
        section: formData.get('section') ?? '',
        copies: parseStrictFormInteger(formData.get('copies') ?? ''),
        year: parseStrictFormInteger(formData.get('year') ?? ''),
      };

      const result = catalog.addBook(payload);
      if (!result.ok) {
        if (result.issues && result.issues.length > 0) {
          showFieldErrors(result.issues);
        } else {
          clearFieldErrors();
        }
        toasts.show({
          variant: 'error',
          title: 'Registration Rejected',
          message: result.message,
          code: result.code,
        });
        return;
      }

      clearFieldErrors();
      registerForm.reset();
      populateSectionControls();
      triggerCatalogRefresh(null, null);
      toasts.show({
        variant: 'success',
        title: 'Book Registered',
        message: result.message,
        code: result.code,
      });
    });
  }

  if (resetFormBtn && registerForm) {
    resetFormBtn.addEventListener('click', () => {
      registerForm.reset();
      clearFieldErrors();
    });
  }

  if (clearLogBtn) {
    clearLogBtn.addEventListener('click', () => {
      diagnosticLogger.clear();
      toasts.show({
        variant: 'info',
        title: 'Log Cleared',
        message: 'Diagnostic error log entries cleared.',
        code: 'LOG_CLEARED',
      });
    });
  }

  populateSectionControls();
  const unsubscribeLogs = diagnosticLogger.subscribe(renderDiagnosticLogs);
  updateMetrics(diagnosticLogger.getEntries().length);
  renderCatalog();

  return {
    catalog,
    toasts,
    destroy() {
      microController.destroy();
      unsubscribeLogs();
      if (refreshTimer !== null) clearTimeout(refreshTimer);
    },
  };
}

if (typeof document !== 'undefined' && document.getElementById('catalog-grid')) {
  bootstrapLibraryApp(document);
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookPlus, RefreshCw, RotateCcw, Search } from 'lucide-react';
import { BookCard } from './components/BookCard';
import { CatalogSkeletonGrid } from './components/CatalogSkeletonGrid';
import { DiagnosticLogPanel } from './components/DiagnosticLogPanel';
import { EdgeCaseLab } from './components/EdgeCaseLab';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastViewport } from './components/ToastViewport';
import { DiagnosticLogEntry, diagnosticLogger } from './core/errorLogger';
import {
  AvailabilityFilter,
  LibraryBook,
  LibraryCatalogService,
} from './core/libraryCatalog';
import {
  applyAriaBusyState,
  createMicroInteractionController,
} from './core/microInteractions';
import { ToastItem, toastManager } from './core/toastManager';
import {
  BOOK_CATEGORIES,
  ValidationIssue,
  parseStrictIntegerFromForm,
} from './core/validation';

const catalogService = new LibraryCatalogService(undefined, diagnosticLogger, true);

interface FormState {
  title: string;
  author: string;
  isbn: string;
  publicationYear: string;
  totalCopies: string;
  category: string;
  shelfCode: string;
}

const INITIAL_FORM: FormState = {
  title: '',
  author: '',
  isbn: '',
  publicationYear: '2024',
  totalCopies: '3',
  category: BOOK_CATEGORIES[0],
  shelfCode: 'CS-301',
};

export default function App() {
  const [books, setBooks] = useState<readonly LibraryBook[]>(() => catalogService.getBooks());
  const [logEntries, setLogEntries] = useState<readonly DiagnosticLogEntry[]>(() =>
    diagnosticLogger.getEntries()
  );
  const [toasts, setToasts] = useState<readonly ToastItem[]>(() => toastManager.getToasts());

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<AvailabilityFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, ValidationIssue>>({});

  const catalogRegionRef = useRef<HTMLDivElement | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const controller = createMicroInteractionController(document);
    const unsubLogs = diagnosticLogger.subscribe(setLogEntries);
    const unsubToasts = toastManager.subscribe(setToasts);

    return () => {
      controller.destroy();
      unsubLogs();
      unsubToasts();
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    applyAriaBusyState(catalogRegionRef.current, isRefreshing);
  }, [isRefreshing]);

  const syncBooks = () => {
    setBooks([...catalogService.getBooks()]);
  };

  const triggerCatalogTransition = (onComplete?: () => void, announceTitle?: string) => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
    }
    setIsRefreshing(true);
    refreshTimerRef.current = setTimeout(() => {
      if (onComplete) onComplete();
      syncBooks();
      setIsRefreshing(false);
      if (announceTitle) {
        toastManager.push({
          variant: 'info',
          title: announceTitle,
          message: `Showing ${catalogService.getBooks().length} cataloged titles.`,
          code: 'CAT_REFRESHED',
        });
      }
    }, 520);
  };

  const handleRefreshCatalog = () => {
    diagnosticLogger.info('CAT_REFRESH_REQUESTED', 'Catalog index refresh triggered.', {
      activeFilter: statusFilter,
      categoryFilter,
    });
    triggerCatalogTransition(undefined, 'Catalog Synchronized');
  };

  const handleResetCatalog = () => {
    triggerCatalogTransition(() => {
      catalogService.resetToDefault();
      setSearchQuery('');
      setStatusFilter('all');
      setCategoryFilter('All');
    }, 'Default Collection Restored');
  };

  const handleBorrow = (bookId: string, borrowerName: string): boolean => {
    const result = catalogService.borrowBook(bookId, borrowerName);
    syncBooks();
    if (result.ok) {
      toastManager.push({
        variant: 'success',
        title: 'Volume Checked Out',
        message: result.message,
        code: result.code,
      });
      return true;
    }
    toastManager.push({
      variant: 'warning',
      title: 'Checkout Rejected',
      message: result.message,
      code: result.code,
    });
    return false;
  };

  const handleReturn = (bookId: string) => {
    const result = catalogService.returnBook(bookId);
    syncBooks();
    if (result.ok) {
      toastManager.push({
        variant: 'success',
        title: 'Volume Returned',
        message: result.message,
        code: result.code,
      });
    } else {
      toastManager.push({
        variant: 'warning',
        title: 'Return Notice',
        message: result.message,
        code: result.code,
      });
    }
  };

  const handleRemove = (bookId: string) => {
    const result = catalogService.removeBook(bookId);
    syncBooks();
    if (result.ok) {
      toastManager.push({
        variant: 'info',
        title: 'Volume Removed',
        message: result.message,
        code: result.code,
      });
    } else {
      toastManager.push({
        variant: 'error',
        title: 'Removal Failed',
        message: result.message,
        code: result.code,
      });
    }
  };

  const handleAddBookSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: form.title,
      author: form.author,
      isbn: form.isbn,
      publicationYear: parseStrictIntegerFromForm(form.publicationYear),
      totalCopies: parseStrictIntegerFromForm(form.totalCopies),
      category: form.category,
      shelfCode: form.shelfCode,
    };

    const result = catalogService.addBook(payload);
    if (!result.ok) {
      const nextErrors: Record<string, ValidationIssue> = {};
      if (result.issues) {
        for (const issue of result.issues) {
          if (!nextErrors[issue.field]) {
            nextErrors[issue.field] = issue;
          }
        }
      }
      setFieldErrors(nextErrors);
      toastManager.push({
        variant: result.code === 'CAT_DUPLICATE_ISBN' ? 'warning' : 'error',
        title: 'Validation Failed',
        message: result.message,
        code: result.code,
      });
      return;
    }

    setFieldErrors({});
    setForm(INITIAL_FORM);
    triggerCatalogTransition(undefined, undefined);
    toastManager.push({
      variant: 'success',
      title: 'Volume Added to Catalog',
      message: result.message,
      code: result.code,
    });
  };

  const filteredBooks = useMemo(() => {
    return catalogService.filterBooks({
      query: searchQuery,
      status: statusFilter,
      category: categoryFilter,
    });
  }, [books, searchQuery, statusFilter, categoryFilter]);

  const metrics = useMemo(() => {
    let totalCopies = 0;
    let availableCopies = 0;
    for (const book of books) {
      totalCopies += book.totalCopies;
      availableCopies += book.availableCopies;
    }
    return {
      totalTitles: books.length,
      availableCopies,
      checkedOutCopies: Math.max(0, totalCopies - availableCopies),
      diagnosticCount: logEntries.length,
    };
  }, [books, logEntries.length]);

  const handleClearLog = () => {
    diagnosticLogger.clear();
    toastManager.push({
      variant: 'info',
      title: 'Diagnostic Log Cleared',
      message: 'All recorded events were cleared from the diagnostic viewer.',
      code: 'LOG_CLEARED',
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-3.5">
          <a
            href="#catalog"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Athenaeum
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex"
          >
            <a
              href="#catalog"
              className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Catalog
            </a>
            <a
              href="#entry-workbench"
              className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Add Volume
            </a>
            <a
              href="#entry-workbench"
              className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Edge-Case Lab
            </a>
            <a
              href="#diagnostics"
              className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Diagnostics
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              data-micro-press
              disabled={isRefreshing}
              onClick={handleRefreshCatalog}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-blue-700 px-4 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isRefreshing ? 'Refreshing…' : 'Refresh Catalog'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] space-y-10 px-6 py-8">
        <section aria-labelledby="hero-heading" className="space-y-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-2">
              <h1
                id="hero-heading"
                className="font-display text-3xl font-bold tracking-tight text-slate-900 text-balance"
              >
                Archival Catalog &amp; Circulation Desk
              </h1>
              <p className="text-sm leading-relaxed text-slate-600">
                Manage holdings, test strict edge-case input boundaries, and inspect non-crashing diagnostic logs across circulation workflows.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-micro-press
                onClick={handleResetCatalog}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restore Seed Data</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">Cataloged Titles</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {metrics.totalTitles}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">Available Copies</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
                {metrics.availableCopies}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">Checked Out</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-700">
                {metrics.checkedOutCopies}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">Diagnostic Events</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {metrics.diagnosticCount}
              </p>
            </div>
          </div>
        </section>

        <ErrorBoundary scopeName="Catalog Directory" logger={diagnosticLogger}>
          <section id="catalog" aria-labelledby="catalog-heading" className="space-y-4">
            <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <label htmlFor="catalog-search" className="sr-only">
                    Search books by title, author, ISBN, or shelf
                  </label>
                  <input
                    id="catalog-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title, author, ISBN, or shelf code…"
                    className="h-9 w-full rounded-md border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <label htmlFor="category-filter" className="sr-only">
                  Filter by category
                </label>
                <select
                  id="category-filter"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
                >
                  <option value="All">All Categories</option>
                  {BOOK_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div
                role="group"
                aria-label="Filter by availability"
                className="flex items-center gap-1 rounded-md bg-slate-100 p-1 self-start lg:self-auto"
              >
                {(
                  [
                    { id: 'all', label: 'All Titles' },
                    { id: 'available', label: 'Available' },
                    { id: 'checked-out', label: 'Checked Out' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    data-micro-press
                    onClick={() => setStatusFilter(tab.id)}
                    className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      statusFilter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <h2 id="catalog-heading" className="font-medium text-slate-700">
                Holdings Directory
              </h2>
              <span className="font-mono tabular-nums" aria-live="polite">
                {isRefreshing
                  ? 'Updating catalog view…'
                  : `${filteredBooks.length} of ${books.length} titles displayed`}
              </span>
            </div>

            <div
              ref={catalogRegionRef}
              aria-busy={isRefreshing ? 'true' : 'false'}
              className="catalog-region"
            >
              {isRefreshing ? (
                <CatalogSkeletonGrid count={6} />
              ) : filteredBooks.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
                  <p className="text-sm font-semibold text-slate-900">No matching volumes found</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Try adjusting your search query, category filter, or availability tab.
                  </p>
                  <button
                    type="button"
                    data-micro-press
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                      setCategoryFilter('All');
                    }}
                    className="mt-4 inline-flex h-9 items-center rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filteredBooks.map((book) => (
                    <BookCard
                      key={book.id}
                      book={book}
                      onBorrow={handleBorrow}
                      onReturn={handleReturn}
                      onRemove={handleRemove}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        </ErrorBoundary>

        <section
          id="entry-workbench"
          aria-label="Volume registration and edge-case testing"
          className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2"
        >
          <ErrorBoundary scopeName="Add Volume Form" logger={diagnosticLogger}>
            <form
              onSubmit={handleAddBookSubmit}
              noValidate
              className="flex h-full flex-col justify-between rounded-lg border border-slate-200 bg-white p-6"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Register New Volume</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Strict type, integer range, and ISBN-10/13 validation enforced on submission.
                    </p>
                  </div>
                  <BookPlus className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="book-title" className="block text-xs font-medium text-slate-700">
                      Title
                    </label>
                    <input
                      id="book-title"
                      type="text"
                      value={form.title}
                      onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                      placeholder="e.g. Introduction to Algorithms"
                      aria-invalid={Boolean(fieldErrors.title)}
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                    />
                    {fieldErrors.title ? (
                      <p className="mt-1 text-xs text-red-700">
                        <span className="font-mono">[{fieldErrors.title.code}]</span>{' '}
                        {fieldErrors.title.message}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label htmlFor="book-author" className="block text-xs font-medium text-slate-700">
                      Author
                    </label>
                    <input
                      id="book-author"
                      type="text"
                      value={form.author}
                      onChange={(e) => setForm((f) => ({ ...f, author: e.target.value }))}
                      placeholder="e.g. Thomas H. Cormen"
                      aria-invalid={Boolean(fieldErrors.author)}
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                    />
                    {fieldErrors.author ? (
                      <p className="mt-1 text-xs text-red-700">
                        <span className="font-mono">[{fieldErrors.author.code}]</span>{' '}
                        {fieldErrors.author.message}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label htmlFor="book-isbn" className="block text-xs font-medium text-slate-700">
                      ISBN-10 or ISBN-13
                    </label>
                    <input
                      id="book-isbn"
                      type="text"
                      value={form.isbn}
                      onChange={(e) => setForm((f) => ({ ...f, isbn: e.target.value }))}
                      placeholder="978-0-262-04630-5"
                      aria-invalid={Boolean(fieldErrors.isbn)}
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                    />
                    {fieldErrors.isbn ? (
                      <p className="mt-1 text-xs text-red-700">
                        <span className="font-mono">[{fieldErrors.isbn.code}]</span>{' '}
                        {fieldErrors.isbn.message}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label htmlFor="book-year" className="block text-xs font-medium text-slate-700">
                      Publication Year (1450–2030)
                    </label>
                    <input
                      id="book-year"
                      type="text"
                      inputMode="numeric"
                      value={form.publicationYear}
                      onChange={(e) => setForm((f) => ({ ...f, publicationYear: e.target.value }))}
                      aria-invalid={Boolean(fieldErrors.publicationYear)}
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                    {fieldErrors.publicationYear ? (
                      <p className="mt-1 text-xs text-red-700">
                        <span className="font-mono">[{fieldErrors.publicationYear.code}]</span>{' '}
                        {fieldErrors.publicationYear.message}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label htmlFor="book-copies" className="block text-xs font-medium text-slate-700">
                      Total Copies (1–500)
                    </label>
                    <input
                      id="book-copies"
                      type="text"
                      inputMode="numeric"
                      value={form.totalCopies}
                      onChange={(e) => setForm((f) => ({ ...f, totalCopies: e.target.value }))}
                      aria-invalid={Boolean(fieldErrors.totalCopies)}
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                    {fieldErrors.totalCopies ? (
                      <p className="mt-1 text-xs text-red-700">
                        <span className="font-mono">[{fieldErrors.totalCopies.code}]</span>{' '}
                        {fieldErrors.totalCopies.message}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label htmlFor="book-category" className="block text-xs font-medium text-slate-700">
                      Category
                    </label>
                    <select
                      id="book-category"
                      value={form.category}
                      onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                    >
                      {BOOK_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="book-shelf" className="block text-xs font-medium text-slate-700">
                      Shelf Code
                    </label>
                    <input
                      id="book-shelf"
                      type="text"
                      value={form.shelfCode}
                      onChange={(e) => setForm((f) => ({ ...f, shelfCode: e.target.value }))}
                      placeholder="CS-301"
                      aria-invalid={Boolean(fieldErrors.shelfCode)}
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                    />
                    {fieldErrors.shelfCode ? (
                      <p className="mt-1 text-xs text-red-700">
                        <span className="font-mono">[{fieldErrors.shelfCode.code}]</span>{' '}
                        {fieldErrors.shelfCode.message}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  data-micro-press
                  onClick={() => {
                    setForm(INITIAL_FORM);
                    setFieldErrors({});
                  }}
                  className="h-9 rounded-md border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Clear Form
                </button>
                <button
                  type="submit"
                  data-micro-press
                  className="h-9 rounded-md bg-slate-900 px-5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Add Volume to Catalog
                </button>
              </div>
            </form>
          </ErrorBoundary>

          <ErrorBoundary scopeName="Edge-Case Lab" logger={diagnosticLogger}>
            <EdgeCaseLab
              catalog={catalogService}
              logger={diagnosticLogger}
              toasts={toastManager}
              onCatalogMutated={syncBooks}
            />
          </ErrorBoundary>
        </section>

        <ErrorBoundary scopeName="Diagnostic Log Viewer" logger={diagnosticLogger}>
          <DiagnosticLogPanel entries={logEntries} onClear={handleClearLog} />
        </ErrorBoundary>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-2 px-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <span>Athenaeum Library Management System</span>
          <span>Local archival storage · Accessible motion &amp; strict edge-case validation</span>
        </div>
      </footer>

      <ToastViewport toasts={toasts} />
    </div>
  );
}

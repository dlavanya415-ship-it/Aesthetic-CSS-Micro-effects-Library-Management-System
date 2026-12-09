import React, { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, BookOpen, CheckCircle2, Clock, Trash2 } from 'lucide-react';
import { LibraryBook } from '../core/libraryCatalog';

interface BookCardProps {
  book: LibraryBook;
  onBorrow: (bookId: string, borrowerName: string) => boolean;
  onReturn: (bookId: string) => void;
  onRemove: (bookId: string) => void;
}

export const BookCard: React.FC<BookCardProps> = ({
  book,
  onBorrow,
  onReturn,
  onRemove,
}) => {
  const [isBorrowing, setIsBorrowing] = useState(false);
  const [borrowerInput, setBorrowerInput] = useState('');

  const isAvailable = book.availableCopies > 0;
  const canReturn = book.availableCopies < book.totalCopies;
  const availabilityRatio =
    book.totalCopies > 0 ? Math.round((book.availableCopies / book.totalCopies) * 100) : 0;

  const handleConfirmBorrow = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onBorrow(book.id, borrowerInput);
    if (ok) {
      setBorrowerInput('');
      setIsBorrowing(false);
    }
  };

  return (
    <article className="micro-elevate catalog-card-enter flex min-h-[212px] flex-col justify-between rounded-lg border border-slate-200 bg-white p-5">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex min-w-0 items-center gap-1.5 truncate">
            <span className="truncate font-medium text-slate-700">{book.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{book.shelfCode}</span>
          </div>
          <span className="shrink-0 font-mono tabular-nums text-slate-500">
            {book.publicationYear}
          </span>
        </div>

        <h3 className="text-base font-semibold leading-snug text-slate-900 line-clamp-2">
          {book.title}
        </h3>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
          <span className="truncate">{book.author}</span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="font-mono tabular-nums text-slate-500">ISBN {book.isbn}</span>
        </div>
      </div>

      <div className="mt-4 space-y-3 border-t border-slate-100 pt-3.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                isAvailable ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {isAvailable ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{isAvailable ? 'Available' : 'Checked out'}</span>
            </span>

            <span className="font-mono tabular-nums text-slate-600">
              {book.availableCopies} / {book.totalCopies} copies
            </span>
          </div>

          <div
            className="h-1 w-full overflow-hidden rounded-full bg-slate-100"
            aria-hidden="true"
          >
            <div
              className={`h-full transition-all duration-200 ${
                isAvailable ? 'bg-emerald-600' : 'bg-amber-500'
              }`}
              style={{ width: `${availabilityRatio}%` }}
            />
          </div>

          {book.lastBorrower ? (
            <p className="truncate text-[11px] text-slate-500">
              Last borrower: <span className="font-medium text-slate-700">{book.lastBorrower}</span>
            </p>
          ) : (
            <p className="flex items-center gap-1 text-[11px] text-slate-400">
              <BookOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>All copies in archival stack</span>
            </p>
          )}
        </div>

        {isBorrowing ? (
          <form onSubmit={handleConfirmBorrow} className="flex items-center gap-2">
            <label htmlFor={`borrower-${book.id}`} className="sr-only">
              Borrower name for {book.title}
            </label>
            <input
              id={`borrower-${book.id}`}
              type="text"
              value={borrowerInput}
              onChange={(e) => setBorrowerInput(e.target.value)}
              placeholder="Borrower full name"
              autoFocus
              className="h-9 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
            />
            <button
              type="submit"
              data-micro-press
              className="h-9 shrink-0 rounded-md bg-blue-700 px-3 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              Confirm
            </button>
            <button
              type="button"
              data-micro-press
              onClick={() => {
                setIsBorrowing(false);
                setBorrowerInput('');
              }}
              className="h-9 shrink-0 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
            >
              Cancel
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-micro-press
              disabled={!isAvailable}
              onClick={() => setIsBorrowing(true)}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 whitespace-nowrap"
            >
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Borrow</span>
            </button>
            <button
              type="button"
              data-micro-press
              disabled={!canReturn}
              onClick={() => onReturn(book.id)}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-300 whitespace-nowrap"
            >
              <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Return</span>
            </button>
            <button
              type="button"
              data-micro-press
              aria-label={`Remove ${book.title}`}
              onClick={() => onRemove(book.id)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </article>
  );
};

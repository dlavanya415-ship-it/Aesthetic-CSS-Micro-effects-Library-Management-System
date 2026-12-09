import React from 'react';

interface CatalogSkeletonGridProps {
  count?: number;
}

export const CatalogSkeletonGrid: React.FC<CatalogSkeletonGridProps> = ({ count = 6 }) => {
  return (
    <div
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
      aria-label="Loading catalog records"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={`skeleton-card-${index}`}
          className="flex min-h-[212px] flex-col justify-between rounded-lg border border-slate-200 bg-white p-5"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="skeleton-line h-3.5 w-28" />
              <div className="skeleton-line h-3.5 w-14" />
            </div>
            <div className="space-y-2">
              <div className="skeleton-line h-5 w-11/12" />
              <div className="skeleton-line h-5 w-2/3" />
            </div>
            <div className="skeleton-line h-3.5 w-3/4" />
          </div>

          <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <div className="skeleton-line h-3.5 w-24" />
              <div className="skeleton-line h-3.5 w-16" />
            </div>
            <div className="flex items-center gap-2">
              <div className="skeleton-line h-9 flex-1" />
              <div className="skeleton-line h-9 w-20" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

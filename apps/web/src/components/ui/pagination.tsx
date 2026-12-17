'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { SelectField } from '@/components/ui/select-field';

export type PageToken = number | 'ellipsis-start' | 'ellipsis-end';

export function buildPaginationTokens(
  currentPage: number,
  totalPages: number,
): PageToken[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  const tokens: PageToken[] = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) {
    tokens.push('ellipsis-start');
  }

  for (let p = start; p <= end; p += 1) {
    tokens.push(p);
  }

  if (end < totalPages - 1) {
    tokens.push('ellipsis-end');
  }

  tokens.push(totalPages);
  return tokens;
}

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

export function Pagination({
  ariaLabel,
  page,
  limit,
  total,
  totalPages,
  itemLabel = 'items',
  onPageChange,
  pageSizeOptions,
  onPageSizeChange,
}: {
  ariaLabel: string;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  itemLabel?: string;
  onPageChange: (nextPage: number) => void;
  pageSizeOptions?: readonly number[];
  onPageSizeChange?: (nextLimit: number) => void;
}) {
  const sizeSelectId = useId();
  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const rangeStart = total === 0 ? 0 : (safePage - 1) * limit + 1;
  const rangeEnd = total === 0 ? 0 : Math.min(safePage * limit, total);
  const tokens = buildPaginationTokens(safePage, safeTotalPages);
  const resolvedPageSizes = pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS;

  return (
    <nav
      aria-label={ariaLabel}
      className="flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-white px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-start">
        <p className="text-xs text-slate-600 tabular-nums">
          Showing{' '}
          <span className="font-semibold text-slate-900">
            {rangeStart.toLocaleString()}–{rangeEnd.toLocaleString()}
          </span>{' '}
          of{' '}
          <span className="font-semibold text-slate-900">
            {total.toLocaleString()}
          </span>{' '}
          {itemLabel}
        </p>

        {onPageSizeChange ? (
          <div className="flex items-center gap-2">
            <label
              htmlFor={sizeSelectId}
              className="sr-only"
            >
              Rows per page
            </label>
            <SelectField
              id={sizeSelectId}
              value={String(limit)}
              onChange={(event) =>
                onPageSizeChange(Number.parseInt(event.target.value, 10))
              }
              className="py-1.5 font-medium tabular-nums sm:text-xs"
            >
              {resolvedPageSizes.map((size) => (
                <option key={size} value={size}>
                  {size} per page
                </option>
              ))}
            </SelectField>
          </div>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-1.5 sm:justify-end">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:bg-slate-50 disabled:text-slate-400"
        >
          <ChevronLeft
            className="h-4 w-4 shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>Previous</span>
        </button>

        <span className="px-2 text-xs font-medium text-slate-600 tabular-nums sm:hidden">
          Page {safePage} of {safeTotalPages}
        </span>

        <div className="hidden items-center gap-1 sm:flex">
          {tokens.map((token) => {
            if (typeof token !== 'number') {
              return (
                <span
                  key={token}
                  aria-hidden="true"
                  className="inline-flex min-h-11 min-w-9 items-center justify-center text-xs font-medium text-slate-400 select-none"
                >
                  …
                </span>
              );
            }

            const isCurrent = token === safePage;
            return (
              <button
                key={token}
                type="button"
                aria-current={isCurrent ? 'page' : undefined}
                aria-label={`Page ${token}`}
                onClick={() => {
                  if (!isCurrent) {
                    onPageChange(token);
                  }
                }}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-2.5 text-xs font-semibold tabular-nums transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                  isCurrent
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {token}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={safePage >= safeTotalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:bg-slate-50 disabled:text-slate-400"
        >
          <span>Next</span>
          <ChevronRight
            className="h-4 w-4 shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </button>
      </div>
    </nav>
  );
}

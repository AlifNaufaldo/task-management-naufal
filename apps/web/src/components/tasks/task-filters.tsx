'use client';

import { useEffect, useId } from 'react';
import {
  TASK_PRIORITY_OPTIONS,
  TASK_SORT_OPTIONS,
  TASK_STATUS_OPTIONS,
} from '@/lib/task-helpers';
import type { TaskPriority, TaskStatus, UserOption } from '@/lib/types';

export type TaskFilterState = {
  status: TaskStatus | '';
  priority: TaskPriority | '';
  assigneeId: string;
  sort: string;
};

export function TaskFilterFields({
  idPrefix,
  filters,
  userOptions,
  onChangeFilter,
  onResetFilters,
  hasActiveFilters,
}: {
  idPrefix: string;
  filters: TaskFilterState;
  userOptions: UserOption[];
  onChangeFilter: (key: keyof TaskFilterState, value: string) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
      <div>
        <label
          htmlFor={`${idPrefix}-status`}
          className="block text-xs font-medium text-slate-700"
        >
          Status
        </label>
        <select
          id={`${idPrefix}-status`}
          value={filters.status}
          onChange={(event) => onChangeFilter('status', event.target.value)}
          className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
        >
          <option value="">All statuses</option>
          {TASK_STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-priority`}
          className="block text-xs font-medium text-slate-700"
        >
          Priority
        </label>
        <select
          id={`${idPrefix}-priority`}
          value={filters.priority}
          onChange={(event) => onChangeFilter('priority', event.target.value)}
          className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
        >
          <option value="">All priorities</option>
          {TASK_PRIORITY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-assignee`}
          className="block text-xs font-medium text-slate-700"
        >
          Assignee
        </label>
        <select
          id={`${idPrefix}-assignee`}
          value={filters.assigneeId}
          onChange={(event) => onChangeFilter('assigneeId', event.target.value)}
          className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
        >
          <option value="">Anyone</option>
          <option value="unassigned">Unassigned</option>
          {userOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label
            htmlFor={`${idPrefix}-sort`}
            className="block text-xs font-medium text-slate-700"
          >
            Sort by
          </label>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="text-xs font-medium text-slate-700 underline underline-offset-4 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Reset filters
            </button>
          ) : null}
        </div>
        <select
          id={`${idPrefix}-sort`}
          value={filters.sort}
          onChange={(event) => onChangeFilter('sort', event.target.value)}
          className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
        >
          {TASK_SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function MobileFilterDrawer({
  open,
  onClose,
  filters,
  userOptions,
  onChangeFilter,
  onResetFilters,
  hasActiveFilters,
}: {
  open: boolean;
  onClose: () => void;
  filters: TaskFilterState;
  userOptions: UserOption[];
  onChangeFilter: (key: keyof TaskFilterState, value: string) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}) {
  const headingId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 md:hidden"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="flex h-full w-full max-w-sm flex-col justify-between border-l border-slate-200 bg-white p-5 shadow-xl"
      >
        <div className="overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2
              id={headingId}
              className="text-base font-semibold tracking-tight text-slate-900"
            >
              Filter and sort tasks
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close filter drawer"
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Done
            </button>
          </div>

          <div className="mt-4">
            <TaskFilterFields
              idPrefix="mobile-filter"
              filters={filters}
              userOptions={userOptions}
              onChangeFilter={onChangeFilter}
              onResetFilters={onResetFilters}
              hasActiveFilters={hasActiveFilters}
            />
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onResetFilters}
            disabled={!hasActiveFilters}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:text-slate-400"
          >
            Clear all
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Apply view
          </button>
        </div>
      </div>
    </div>
  );
}

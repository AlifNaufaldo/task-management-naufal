'use client';

import {
  CheckCircle2,
  CircleDashed,
  Clock,
  Layers,
  RotateCcw,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useDialogFocusTrap } from '@/components/ui/focus-trap';
import { SelectField } from '@/components/ui/select-field';
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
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

export const DEFAULT_TASK_FILTERS: TaskFilterState = {
  status: '',
  priority: '',
  assigneeId: '',
  sort: 'createdAt:desc',
};

const STATUS_TABS: Array<{
  value: TaskStatus | '';
  label: string;
  Icon: typeof Layers;
}> = [
  { value: '', label: 'All', Icon: Layers },
  { value: 'TODO', label: 'To Do', Icon: CircleDashed },
  { value: 'IN_PROGRESS', label: 'In Progress', Icon: Clock },
  { value: 'DONE', label: 'Done', Icon: CheckCircle2 },
];

export function TaskStatusTabs({
  value,
  onChange,
}: {
  value: TaskStatus | '';
  onChange: (nextStatus: TaskStatus | '') => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Filter tasks by status"
      className="flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-200/90 bg-slate-100/80 p-1"
    >
      {STATUS_TABS.map((tab) => {
        const active = value === tab.value;
        const Icon = tab.Icon;
        return (
          <button
            key={tab.value || 'all'}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (!active) {
                onChange(tab.value);
              }
            }}
            className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
              active
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
            }`}
          >
            <Icon
              className={`h-3.5 w-3.5 shrink-0 ${
                active ? 'text-slate-900' : 'text-slate-500'
              }`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ActiveFilterChips({
  filters,
  searchQuery,
  userOptions,
  onRemoveFilter,
  onClearSearch,
  onClearAll,
}: {
  filters: TaskFilterState;
  searchQuery: string;
  userOptions: UserOption[];
  onRemoveFilter: (key: keyof TaskFilterState) => void;
  onClearSearch: () => void;
  onClearAll: () => void;
}) {
  const chips: Array<{ key: string; label: string; onDismiss: () => void }> = [];

  if (searchQuery.trim()) {
    chips.push({
      key: 'q',
      label: `Search: "${searchQuery.trim()}"`,
      onDismiss: onClearSearch,
    });
  }

  if (filters.status) {
    chips.push({
      key: 'status',
      label: `Status: ${STATUS_LABELS[filters.status]}`,
      onDismiss: () => onRemoveFilter('status'),
    });
  }

  if (filters.priority) {
    chips.push({
      key: 'priority',
      label: `Priority: ${PRIORITY_LABELS[filters.priority]}`,
      onDismiss: () => onRemoveFilter('priority'),
    });
  }

  if (filters.assigneeId) {
    const assigneeLabel =
      filters.assigneeId === 'unassigned'
        ? 'Unassigned'
        : (userOptions.find((u) => u.id === filters.assigneeId)?.name ??
          'Selected user');
    chips.push({
      key: 'assigneeId',
      label: `Assignee: ${assigneeLabel}`,
      onDismiss: () => onRemoveFilter('assigneeId'),
    });
  }

  if (filters.sort !== 'createdAt:desc') {
    const sortLabel =
      TASK_SORT_OPTIONS.find((opt) => opt.value === filters.sort)?.label ??
      filters.sort;
    chips.push({
      key: 'sort',
      label: `Sort: ${sortLabel}`,
      onDismiss: () => onRemoveFilter('sort'),
    });
  }

  if (chips.length === 0) {
    return null;
  }

  return (
    <div
      aria-label="Active filters"
      className="flex flex-wrap items-center gap-2"
    >
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex min-h-9 items-center gap-1 rounded-full border border-slate-300 bg-white py-1 pr-1 pl-3 text-xs font-medium text-slate-800 shadow-2xs"
        >
          <span>{chip.label}</span>
          <button
            type="button"
            onClick={chip.onDismiss}
            aria-label={`Remove ${chip.label} filter`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </span>
      ))}

      <button
        type="button"
        onClick={onClearAll}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-slate-700 underline underline-offset-4 transition hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
      >
        <RotateCcw className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        <span>Clear all</span>
      </button>
    </div>
  );
}

export function TaskFilterFields({
  idPrefix,
  filters,
  userOptions,
  onChangeFilter,
  onResetFilters,
  hasActiveFilters,
  showInlineReset = true,
}: {
  idPrefix: string;
  filters: TaskFilterState;
  userOptions: UserOption[];
  onChangeFilter: (key: keyof TaskFilterState, value: string) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
  showInlineReset?: boolean;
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
        <SelectField
          id={`${idPrefix}-status`}
          wrapperClassName="mt-1"
          value={filters.status}
          onChange={(event) => onChangeFilter('status', event.target.value)}
        >
          <option value="">All statuses</option>
          {TASK_STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-priority`}
          className="block text-xs font-medium text-slate-700"
        >
          Priority
        </label>
        <SelectField
          id={`${idPrefix}-priority`}
          wrapperClassName="mt-1"
          value={filters.priority}
          onChange={(event) => onChangeFilter('priority', event.target.value)}
        >
          <option value="">All priorities</option>
          {TASK_PRIORITY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-assignee`}
          className="block text-xs font-medium text-slate-700"
        >
          Assignee
        </label>
        <SelectField
          id={`${idPrefix}-assignee`}
          wrapperClassName="mt-1"
          value={filters.assigneeId}
          onChange={(event) => onChangeFilter('assigneeId', event.target.value)}
        >
          <option value="">Anyone</option>
          <option value="unassigned">Unassigned</option>
          {userOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </SelectField>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label
            htmlFor={`${idPrefix}-sort`}
            className="block text-xs font-medium text-slate-700"
          >
            Sort by
          </label>
          {showInlineReset && hasActiveFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="text-xs font-medium text-slate-700 underline underline-offset-4 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Reset filters
            </button>
          ) : null}
        </div>
        <SelectField
          id={`${idPrefix}-sort`}
          wrapperClassName="mt-1"
          value={filters.sort}
          onChange={(event) => onChangeFilter('sort', event.target.value)}
        >
          {TASK_SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
      </div>
    </div>
  );
}

function hasAnyDraftFilter(draft: TaskFilterState): boolean {
  return Boolean(
    draft.status ||
      draft.priority ||
      draft.assigneeId ||
      draft.sort !== 'createdAt:desc',
  );
}

export function MobileFilterDrawer({
  open,
  onClose,
  filters,
  userOptions,
  onApplyFilters,
  onResetFilters,
  hasActiveFilters,
}: {
  open: boolean;
  onClose: () => void;
  filters: TaskFilterState;
  userOptions: UserOption[];
  onApplyFilters: (nextFilters: TaskFilterState) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}) {
  const headingId = useId();
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const [draftFilters, setDraftFilters] = useState<TaskFilterState>(filters);

  useEffect(() => {
    if (open) {
      setDraftFilters(filters);
    }
  }, [open, filters]);

  useDialogFocusTrap({
    open,
    containerRef: drawerRef,
    onClose,
    initialFocusSelector: 'select, button',
  });

  if (!open) {
    return null;
  }

  const canClear = hasActiveFilters || hasAnyDraftFilter(draftFilters);

  const handleDraftChange = (key: keyof TaskFilterState, value: string) => {
    setDraftFilters((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleClearAll = () => {
    setDraftFilters(DEFAULT_TASK_FILTERS);
    onResetFilters();
    onClose();
  };

  const handleApply = () => {
    onApplyFilters(draftFilters);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[1px] md:hidden"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        className="flex h-dvh w-full max-w-sm flex-col justify-between overscroll-contain border-l border-slate-200 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl focus:outline-none"
      >
        <div className="overflow-y-auto pr-0.5">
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
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4">
            <TaskFilterFields
              idPrefix="mobile-filter"
              filters={draftFilters}
              userOptions={userOptions}
              onChangeFilter={handleDraftChange}
              onResetFilters={handleClearAll}
              hasActiveFilters={canClear}
              showInlineReset={false}
            />
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={handleClearAll}
            disabled={!canClear}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:text-slate-400"
          >
            Clear all
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Apply filters
          </button>
        </div>
      </div>
    </div>
  );
}

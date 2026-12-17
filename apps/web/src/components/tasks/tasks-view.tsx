'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  CircleDashed,
  Clock,
  Kanban,
  LayoutList,
  ListTodo,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  UserX,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  TaskPriorityBadge,
  TaskStatusBadge,
} from '@/components/tasks/task-badges';
import {
  ActiveFilterChips,
  MobileFilterDrawer,
  TaskFilterFields,
  type TaskFilterState,
  TaskStatusTabs,
} from '@/components/tasks/task-filters';
import {
  TaskFormModal,
  type TaskMutationPayload,
} from '@/components/tasks/task-form-modal';
import { Pagination } from '@/components/ui/pagination';
import { StatusPillSelect } from '@/components/ui/status-pill-select';
import { ApiError, apiFetch } from '@/lib/api-client';
import {
  canUpdateTaskStatus,
  formatShortDate,
  getInitials,
  isTaskOverdue,
  TASK_SORT_OPTIONS,
  withViewTransition,
} from '@/lib/task-helpers';
import { track } from '@/lib/tracker';
import type {
  AuthUser,
  PaginatedResponse,
  TaskItem,
  TaskPriority,
  TaskStatus,
  UserOption,
} from '@/lib/types';
import { useCurrentUser } from '@/providers/auth-provider';

const VALID_STATUSES = new Set<TaskStatus>(['TODO', 'IN_PROGRESS', 'DONE']);
const VALID_PRIORITIES = new Set<TaskPriority>(['LOW', 'MEDIUM', 'HIGH']);
const VALID_SORTS = new Set(TASK_SORT_OPTIONS.map((item) => item.value));
const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

export type TasksViewMode = 'list' | 'board';

const BOARD_COLUMNS: Array<{
  status: TaskStatus;
  title: string;
  Icon: typeof CircleDashed;
  headerClasses: string;
  iconClasses: string;
  countClasses: string;
}> = [
  {
    status: 'TODO',
    title: 'To Do',
    Icon: CircleDashed,
    headerClasses: 'border-slate-200/90 bg-slate-100/80 text-slate-900',
    iconClasses: 'text-slate-600',
    countClasses: 'bg-white text-slate-700 border-slate-200',
  },
  {
    status: 'IN_PROGRESS',
    title: 'In Progress',
    Icon: Clock,
    headerClasses: 'border-sky-200/90 bg-sky-50/90 text-sky-950',
    iconClasses: 'text-sky-600',
    countClasses: 'bg-white text-sky-900 border-sky-200',
  },
  {
    status: 'DONE',
    title: 'Done',
    Icon: CheckCircle2,
    headerClasses: 'border-emerald-200/90 bg-emerald-50/90 text-emerald-950',
    iconClasses: 'text-emerald-600',
    countClasses: 'bg-white text-emerald-900 border-emerald-200',
  },
];

function parsePositiveInt(raw: string | null, fallback: number): number {
  if (!raw) {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
}

function TaskMetadataRow({ task }: { task: TaskItem }) {
  const overdue = isTaskOverdue(task.dueDate, task.status);

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
      <span
        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium tabular-nums ${
          overdue
            ? 'border border-rose-300 bg-rose-50 text-rose-900'
            : 'border border-slate-200/80 bg-slate-50 text-slate-700'
        }`}
      >
        {overdue ? (
          <AlertTriangle
            className="h-3.5 w-3.5 shrink-0 text-rose-700"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        ) : (
          <Calendar
            className="h-3.5 w-3.5 shrink-0 text-slate-500"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        )}
        <span>
          {overdue
            ? `Overdue · ${formatShortDate(task.dueDate)}`
            : formatShortDate(task.dueDate)}
        </span>
      </span>

      <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-slate-700">
        {task.assignee ? (
          <>
            <span
              aria-hidden="true"
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-800 font-mono text-[9px] font-semibold text-white"
            >
              {getInitials(task.assignee.name)}
            </span>
            <span className="max-w-32 truncate font-medium text-slate-800">
              {task.assignee.name}
            </span>
          </>
        ) : (
          <>
            <UserX
              className="h-3.5 w-3.5 shrink-0 text-slate-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span className="text-slate-500">Unassigned</span>
          </>
        )}
      </span>

      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-slate-700 tabular-nums">
        <MessageSquare
          className="h-3.5 w-3.5 shrink-0 text-slate-500"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span>{task._count.comments}</span>
      </span>
    </div>
  );
}

function ListTaskCard({
  task,
  user,
  isUpdating,
  onQuickStatusChange,
}: {
  task: TaskItem;
  user: AuthUser;
  isUpdating: boolean;
  onQuickStatusChange: (nextStatus: TaskStatus) => void;
}) {
  const statusEditable = canUpdateTaskStatus(user, task);

  return (
    <li
      style={{ viewTransitionName: `task-${task.id}` }}
      className="relative rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs transition hover:border-slate-300 focus-within:z-20"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <TaskPriorityBadge priority={task.priority} />
            {!statusEditable ? <TaskStatusBadge status={task.status} /> : null}
          </div>

          <h2 className="mt-2 text-base font-semibold tracking-tight text-slate-900">
            <Link
              href={`/tasks/${task.id}`}
              className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              {task.title}
            </Link>
          </h2>

          {task.description ? (
            <p className="mt-1 line-clamp-2 text-sm text-slate-600">
              {task.description}
            </p>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <TaskMetadataRow task={task} />
            <span className="text-xs text-slate-500">
              by <strong className="font-medium text-slate-700">{task.creator.name}</strong>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
          {statusEditable ? (
            <StatusPillSelect
              id={`status-${task.id}`}
              value={task.status}
              disabled={isUpdating}
              ariaLabel={`Update status for ${task.title}`}
              onChange={onQuickStatusChange}
            />
          ) : null}

          <Link
            href={`/tasks/${task.id}`}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <span>View details</span>
            <ArrowRight
              className="h-3.5 w-3.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </li>
  );
}

function BoardTaskCard({
  task,
  user,
  isUpdating,
  onQuickStatusChange,
}: {
  task: TaskItem;
  user: AuthUser;
  isUpdating: boolean;
  onQuickStatusChange: (nextStatus: TaskStatus) => void;
}) {
  const statusEditable = canUpdateTaskStatus(user, task);

  return (
    <li
      style={{ viewTransitionName: `task-${task.id}` }}
      className="relative flex flex-col justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs transition hover:border-slate-300 focus-within:z-20"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <TaskPriorityBadge priority={task.priority} />
          <Link
            href={`/tasks/${task.id}`}
            aria-label={`Open ${task.title}`}
            className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <span>Open</span>
            <ArrowRight
              className="h-3 w-3"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </Link>
        </div>

        <h3 className="mt-2 text-sm font-semibold tracking-tight text-slate-900">
          <Link
            href={`/tasks/${task.id}`}
            className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            {task.title}
          </Link>
        </h3>

        {task.description ? (
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
            {task.description}
          </p>
        ) : null}
      </div>

      <div className="space-y-2.5 border-t border-slate-100 pt-2.5">
        <TaskMetadataRow task={task} />

        <div className="flex items-center justify-between gap-2">
          {statusEditable ? (
            <StatusPillSelect
              id={`board-status-${task.id}`}
              value={task.status}
              disabled={isUpdating}
              align="left"
              ariaLabel={`Update status for ${task.title}`}
              onChange={onQuickStatusChange}
            />
          ) : (
            <TaskStatusBadge status={task.status} />
          )}
        </div>
      </div>
    </li>
  );
}

export function TasksView() {
  const { user } = useCurrentUser();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const page = parsePositiveInt(searchParams.get('page'), 1);
  const limit = Math.min(100, parsePositiveInt(searchParams.get('limit'), 10));

  const rawView = searchParams.get('view');
  const viewMode: TasksViewMode = rawView === 'board' ? 'board' : 'list';

  const rawStatus = searchParams.get('status') ?? '';
  const status: TaskStatus | '' = VALID_STATUSES.has(rawStatus as TaskStatus)
    ? (rawStatus as TaskStatus)
    : '';

  const rawPriority = searchParams.get('priority') ?? '';
  const priority: TaskPriority | '' = VALID_PRIORITIES.has(
    rawPriority as TaskPriority,
  )
    ? (rawPriority as TaskPriority)
    : '';

  const assigneeId = searchParams.get('assigneeId') ?? '';
  const urlQuery = searchParams.get('q') ?? '';
  const rawSort = searchParams.get('sort') ?? 'createdAt:desc';
  const sort = VALID_SORTS.has(rawSort) ? rawSort : 'createdAt:desc';

  const [searchInput, setSearchInput] = useState(urlQuery);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    setSearchInput(urlQuery);
  }, [urlQuery]);

  const updateUrlParams = useCallback(
    (updates: Record<string, string | null>, resetPage = true) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === '') {
          next.delete(key);
        } else {
          next.set(key, value);
        }
      }
      if (resetPage) {
        next.delete('page');
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  useEffect(() => {
    const trimmedInput = searchInput.trim();
    const trimmedUrl = urlQuery.trim();
    if (trimmedInput === trimmedUrl) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (trimmedInput.length > 0) {
        track('search_performed', {
          queryLength: trimmedInput.length,
        });
      }
      updateUrlParams({ q: trimmedInput || null }, true);
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchInput, urlQuery, updateUrlParams]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (status) count += 1;
    if (priority) count += 1;
    if (assigneeId) count += 1;
    if (sort !== 'createdAt:desc') count += 1;
    return count;
  }, [status, priority, assigneeId, sort]);

  const hasAnyFilterOrSearch =
    activeFilterCount > 0 || urlQuery.trim().length > 0;

  const userOptionsQuery = useQuery({
    queryKey: ['users', 'options'],
    queryFn: () => apiFetch<{ items: UserOption[] }>('/users/options'),
    staleTime: 60_000,
  });

  const tasksQueryString = useMemo(() => {
    const qs = new URLSearchParams();
    qs.set('page', String(page));
    qs.set('limit', String(limit));
    qs.set('sort', sort);
    if (status) qs.set('status', status);
    if (priority) qs.set('priority', priority);
    if (assigneeId) qs.set('assigneeId', assigneeId);
    if (urlQuery.trim()) qs.set('q', urlQuery.trim());
    return qs.toString();
  }, [page, limit, sort, status, priority, assigneeId, urlQuery]);

  const tasksQuery = useQuery({
    queryKey: ['tasks', 'list', tasksQueryString],
    queryFn: () =>
      apiFetch<PaginatedResponse<TaskItem>>(`/tasks?${tasksQueryString}`),
    placeholderData: keepPreviousData,
  });

  const createTaskMutation = useMutation({
    mutationFn: (payload: TaskMutationPayload) =>
      apiFetch<TaskItem>('/tasks', {
        method: 'POST',
        body: payload,
      }),
    onSuccess: async (created) => {
      track('task_created', {
        taskId: created.id,
        status: created.status,
        priority: created.priority,
        hasAssignee: Boolean(created.assigneeId),
      });
      await queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });

  const quickStatusMutation = useMutation({
    mutationFn: ({
      id,
      previousStatus,
      nextStatus,
    }: {
      id: string;
      previousStatus: TaskStatus;
      nextStatus: TaskStatus;
    }) =>
      apiFetch<TaskItem>(`/tasks/${id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      }).then((updated) => ({ updated, previousStatus })),
    onSuccess: async ({ updated, previousStatus }) => {
      setStatusError(null);
      track('task_status_changed', {
        taskId: updated.id,
        fromStatus: previousStatus,
        toStatus: updated.status,
        source: viewMode === 'board' ? 'board' : 'list',
      });
      queryClient.setQueryData(['tasks', 'detail', updated.id], updated);
      await queryClient.invalidateQueries({ queryKey: ['tasks', 'list'] });
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setStatusError(err.message);
      } else {
        setStatusError('Failed to update task status. Please retry.');
      }
    },
  });

  const handleFilterChange = (key: keyof TaskFilterState, value: string) => {
    track('filter_applied', {
      filter: key,
      value: value || 'all',
    });
    if (key === 'sort') {
      updateUrlParams(
        { sort: value === 'createdAt:desc' ? null : value },
        true,
      );
      return;
    }
    updateUrlParams({ [key]: value || null }, true);
  };

  const handleApplyMobileFilters = (nextFilters: TaskFilterState) => {
    track('filter_applied', {
      filter: 'drawer_apply',
      value: [
        nextFilters.status || 'all',
        nextFilters.priority || 'all',
        nextFilters.assigneeId || 'anyone',
        nextFilters.sort,
      ].join(','),
    });
    updateUrlParams(
      {
        status: nextFilters.status || null,
        priority: nextFilters.priority || null,
        assigneeId: nextFilters.assigneeId || null,
        sort: nextFilters.sort === 'createdAt:desc' ? null : nextFilters.sort,
      },
      true,
    );
  };

  const handleClearAllFilters = () => {
    track('filter_applied', { filter: 'reset', value: 'all' });
    setSearchInput('');
    const next = new URLSearchParams();
    if (viewMode === 'board') {
      next.set('view', 'board');
    }
    if (limit !== 10) {
      next.set('limit', String(limit));
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handleSwitchViewMode = (nextMode: TasksViewMode) => {
    if (nextMode === viewMode) {
      return;
    }
    withViewTransition(() => {
      updateUrlParams(
        { view: nextMode === 'board' ? 'board' : null },
        false,
      );
    });
  };

  const handleQuickStatusUpdate = (
    taskId: string,
    previousStatus: TaskStatus,
    nextStatus: TaskStatus,
  ) => {
    withViewTransition(() => {
      quickStatusMutation.mutate({
        id: taskId,
        previousStatus,
        nextStatus,
      });
    });
  };

  const filterState: TaskFilterState = {
    status,
    priority,
    assigneeId,
    sort,
  };

  const userOptions = userOptionsQuery.data?.items ?? [];
  const tasksData = tasksQuery.data;

  const groupedBoardTasks = useMemo(() => {
    const groups: Record<TaskStatus, TaskItem[]> = {
      TODO: [],
      IN_PROGRESS: [],
      DONE: [],
    };
    for (const item of tasksData?.items ?? []) {
      groups[item.status].push(item);
    }
    return groups;
  }, [tasksData?.items]);

  return (
    <section aria-labelledby="tasks-heading" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1
            id="tasks-heading"
            className="text-2xl font-semibold tracking-tight text-slate-900"
          >
            Workspace Tasks
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {user.role === 'ADMIN'
              ? 'Viewing all workspace tasks across every team member.'
              : 'Viewing tasks created by you or assigned to you.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Workspace layout view"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white p-1 shadow-2xs"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'list'}
              onClick={() => handleSwitchViewMode('list')}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                viewMode === 'list'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <LayoutList
                className="h-3.5 w-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>List</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'board'}
              onClick={() => handleSwitchViewMode('board')}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                viewMode === 'board'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Kanban
                className="h-3.5 w-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Board</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-2xs transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 active:bg-slate-950"
          >
            <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>New task</span>
          </button>
        </div>
      </div>

      <TaskStatusTabs
        value={status}
        onChange={(nextStatus) => handleFilterChange('status', nextStatus)}
      />

      <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor="tasks-search"
              className="block text-xs font-medium text-slate-700"
            >
              Search tasks
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                id="tasks-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by title or description..."
                className="block min-h-11 w-full rounded-lg border border-slate-300 bg-white py-2 pr-11 pl-10 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none sm:text-sm"
              />
              {searchInput ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchInput('');
                    updateUrlParams({ q: null }, true);
                  }}
                  className="absolute top-1/2 right-0 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-r-lg text-slate-500 transition hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-slate-900"
                >
                  <X
                    className="h-4 w-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>
              ) : null}
            </div>
          </div>

          <div className="md:hidden">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <SlidersHorizontal
                className="h-4 w-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Filters &amp; Sort</span>
              {activeFilterCount > 0 ? (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-slate-900 px-1.5 py-0.5 font-mono text-xs font-semibold text-white tabular-nums">
                  {activeFilterCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>

        <div className="mt-4 hidden border-t border-slate-100 pt-4 md:block">
          <TaskFilterFields
            idPrefix="desktop-filter"
            filters={filterState}
            userOptions={userOptions}
            onChangeFilter={handleFilterChange}
            onResetFilters={handleClearAllFilters}
            hasActiveFilters={hasAnyFilterOrSearch}
          />
        </div>
      </div>

      <ActiveFilterChips
        filters={filterState}
        searchQuery={urlQuery}
        userOptions={userOptions}
        onRemoveFilter={(key) =>
          handleFilterChange(key, key === 'sort' ? 'createdAt:desc' : '')
        }
        onClearSearch={() => {
          setSearchInput('');
          updateUrlParams({ q: null }, true);
        }}
        onClearAll={handleClearAllFilters}
      />

      <MobileFilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        filters={filterState}
        userOptions={userOptions}
        onApplyFilters={handleApplyMobileFilters}
        onResetFilters={handleClearAllFilters}
        hasActiveFilters={hasAnyFilterOrSearch}
      />

      {statusError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span>{statusError}</span>
          <button
            type="button"
            onClick={() => setStatusError(null)}
            className="min-h-9 px-2 text-xs font-semibold underline underline-offset-4"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {tasksQuery.isLoading ? (
        <div role="status" aria-live="polite" className="space-y-3">
          <p className="text-xs font-medium text-slate-600">
            Loading workspace tasks...
          </p>
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="h-5 w-2/5 rounded bg-slate-200" />
              <div className="mt-3 h-4 w-3/4 rounded bg-slate-100" />
              <div className="mt-4 flex gap-3">
                <div className="h-6 w-20 rounded bg-slate-100" />
                <div className="h-6 w-24 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : tasksQuery.isError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-5"
        >
          <div className="flex items-center gap-2">
            <AlertCircle
              className="h-4 w-4 text-red-800"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h2 className="text-sm font-semibold text-red-900">
              Could not load tasks
            </h2>
          </div>
          <p className="mt-1 text-sm text-red-800">
            {tasksQuery.error instanceof ApiError
              ? tasksQuery.error.message
              : 'A network error prevented loading your task list.'}
          </p>
          <button
            type="button"
            onClick={() => void tasksQuery.refetch()}
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg border border-red-400 bg-white px-4 py-2 text-sm font-medium text-red-900 transition hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
          >
            Retry loading tasks
          </button>
        </div>
      ) : tasksData && tasksData.items.length === 0 ? (
        <div className="rounded-xl border border-slate-200/90 bg-white p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
            <ListTodo className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            {hasAnyFilterOrSearch
              ? 'No tasks match your current filters'
              : 'No tasks in your workspace yet'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            {hasAnyFilterOrSearch
              ? 'Clear the active search query or filters to view all visible work items.'
              : 'Create your first task to assign work, set due dates, and collaborate with comments.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {hasAnyFilterOrSearch ? (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <RotateCcw
                  className="h-4 w-4"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Clear filters</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Create task</span>
            </button>
          </div>
        </div>
      ) : tasksData ? (
        <div
          className={`space-y-4 transition-opacity ${
            tasksQuery.isPlaceholderData ? 'opacity-70' : 'opacity-100'
          }`}
        >
          {viewMode === 'list' ? (
            <ul className="space-y-3">
              {tasksData.items.map((task) => {
                const isUpdatingThis =
                  quickStatusMutation.isPending &&
                  quickStatusMutation.variables?.id === task.id;

                return (
                  <ListTaskCard
                    key={task.id}
                    task={task}
                    user={user}
                    isUpdating={isUpdatingThis}
                    onQuickStatusChange={(nextStatus) =>
                      handleQuickStatusUpdate(task.id, task.status, nextStatus)
                    }
                  />
                );
              })}
            </ul>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {BOARD_COLUMNS.map((column) => {
                const ColumnIcon = column.Icon;
                const columnTasks = groupedBoardTasks[column.status];
                return (
                  <section
                    key={column.status}
                    aria-label={`${column.title} column`}
                    className="flex flex-col rounded-xl border border-slate-200/90 bg-slate-100/50 p-3"
                  >
                    <div
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${column.headerClasses}`}
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <ColumnIcon
                          className={`h-4 w-4 shrink-0 ${column.iconClasses}`}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>{column.title}</span>
                      </div>
                      <span
                        className={`inline-flex min-w-6 items-center justify-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${column.countClasses}`}
                      >
                        {columnTasks.length}
                      </span>
                    </div>

                    {columnTasks.length === 0 ? (
                      <div className="mt-3 flex min-h-28 items-center justify-center rounded-lg border border-dashed border-slate-300/80 bg-white/60 p-4 text-center text-xs text-slate-500">
                        No {column.title.toLowerCase()} tasks on this page
                      </div>
                    ) : (
                      <ul className="mt-3 space-y-2.5">
                        {columnTasks.map((task) => {
                          const isUpdatingThis =
                            quickStatusMutation.isPending &&
                            quickStatusMutation.variables?.id === task.id;
                          return (
                            <BoardTaskCard
                              key={task.id}
                              task={task}
                              user={user}
                              isUpdating={isUpdatingThis}
                              onQuickStatusChange={(nextStatus) =>
                                handleQuickStatusUpdate(
                                  task.id,
                                  task.status,
                                  nextStatus,
                                )
                              }
                            />
                          );
                        })}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
          )}

          <Pagination
            ariaLabel="Tasks pagination"
            page={tasksData.page}
            limit={tasksData.limit}
            total={tasksData.total}
            totalPages={tasksData.totalPages}
            itemLabel={tasksData.total === 1 ? 'task' : 'tasks'}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
            onPageSizeChange={(nextLimit) =>
              updateUrlParams(
                { limit: nextLimit === 10 ? null : String(nextLimit) },
                true,
              )
            }
            onPageChange={(nextPage) =>
              updateUrlParams(
                { page: nextPage <= 1 ? null : String(nextPage) },
                false,
              )
            }
          />
        </div>
      ) : null}

      <TaskFormModal
        open={createOpen}
        mode="create"
        userOptions={userOptions}
        onClose={() => setCreateOpen(false)}
        onSubmitTask={async (payload) => {
          await createTaskMutation.mutateAsync(payload);
        }}
      />
    </section>
  );
}

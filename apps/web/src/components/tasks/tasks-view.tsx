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
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  CircleDashed,
  Clock,
  ExternalLink,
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
  AssigneeFilterSelect,
  MobileFilterDrawer,
  type TaskFilterState,
  TaskStatusTabs,
} from '@/components/tasks/task-filters';
import {
  TaskFormModal,
  type TaskMutationPayload,
} from '@/components/tasks/task-form-modal';
import { CustomSelect } from '@/components/ui/custom-select';
import { Modal } from '@/components/ui/modal';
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
  dotClasses: string;
  iconClasses: string;
  dropClasses: string;
}> = [
  {
    status: 'TODO',
    title: 'To Do',
    Icon: CircleDashed,
    dotClasses: 'bg-slate-400',
    iconClasses: 'text-slate-600',
    dropClasses: 'bg-slate-100/80 ring-inset ring-2 ring-slate-900/15',
  },
  {
    status: 'IN_PROGRESS',
    title: 'In Progress',
    Icon: Clock,
    dotClasses: 'bg-sky-500',
    iconClasses: 'text-sky-600',
    dropClasses: 'bg-sky-50/70 ring-inset ring-2 ring-sky-500/30',
  },
  {
    status: 'DONE',
    title: 'Done',
    Icon: CheckCircle2,
    dotClasses: 'bg-emerald-500',
    iconClasses: 'text-emerald-600',
    dropClasses: 'bg-emerald-50/70 ring-inset ring-2 ring-emerald-500/30',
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
              className="h-4 w-4 shrink-0"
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
  isDragging,
  onDragStart,
  onDragEnd,
  onOpenPreview,
  onQuickStatusChange,
}: {
  task: TaskItem;
  user: AuthUser;
  isUpdating: boolean;
  isDragging: boolean;
  onDragStart: (event: React.DragEvent<HTMLLIElement>) => void;
  onDragEnd: () => void;
  onOpenPreview: () => void;
  onQuickStatusChange: (nextStatus: TaskStatus) => void;
}) {
  const statusEditable = canUpdateTaskStatus(user, task);
  const canDrag = statusEditable && !isUpdating;
  const overdue = isTaskOverdue(task.dueDate, task.status);

  return (
    <li
      style={{ viewTransitionName: `task-${task.id}` }}
      draggable={canDrag}
      onDragStart={canDrag ? onDragStart : undefined}
      onDragEnd={onDragEnd}
      onClick={onOpenPreview}
      className={`group relative flex cursor-pointer flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs transition duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm motion-reduce:hover:translate-y-0 focus-within:z-20 ${
        canDrag ? 'active:cursor-grabbing' : ''
      } ${isDragging ? 'opacity-50 ring-2 ring-slate-900/20' : ''}`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <TaskPriorityBadge priority={task.priority} />
          {task._count.comments > 0 ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 tabular-nums">
              <MessageSquare
                className="h-3.5 w-3.5 shrink-0 text-slate-400"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              {task._count.comments}
            </span>
          ) : null}
        </div>

        <h3 className="mt-2.5 text-sm leading-snug font-semibold tracking-tight text-slate-950">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onOpenPreview();
            }}
            className="text-left transition group-hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            {task.title}
          </button>
        </h3>

        {task.description ? (
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
            {task.description}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex min-w-0 items-center gap-2 text-[11px] text-slate-600">
          {task.assignee ? (
            <span
              title={task.assignee.name}
              className="inline-flex items-center gap-1.5 truncate"
            >
              <span
                aria-hidden="true"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 font-mono text-[9px] font-semibold text-white"
              >
                {getInitials(task.assignee.name)}
              </span>
              <span className="max-w-24 truncate font-medium text-slate-700">
                {task.assignee.name.split(' ')[0]}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-slate-400">
              <UserX
                className="h-3.5 w-3.5 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Unassigned</span>
            </span>
          )}

          {task.dueDate ? (
            <span
              className={`inline-flex items-center gap-1 font-medium tabular-nums ${
                overdue ? 'text-rose-700' : 'text-slate-500'
              }`}
            >
              <span>·</span>
              <span>{formatShortDate(task.dueDate)}</span>
            </span>
          ) : null}
        </div>

        <div
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {statusEditable ? (
            <StatusPillSelect
              id={`board-status-${task.id}`}
              value={task.status}
              disabled={isUpdating}
              align="right"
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
  const viewMode: TasksViewMode = rawView === 'list' ? 'list' : 'board';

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
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<TaskStatus | null>(null);
  const [previewTaskId, setPreviewTaskId] = useState<string | null>(null);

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
    if (viewMode === 'list') {
      next.set('view', 'list');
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
        { view: nextMode === 'list' ? 'list' : null },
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
            className="inline-flex h-11 items-stretch gap-1 rounded-lg border border-slate-300 bg-slate-100/80 p-1 shadow-2xs"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'list'}
              onClick={() => handleSwitchViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                viewMode === 'list'
                  ? 'bg-white font-semibold text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
              }`}
            >
              <LayoutList
                className="h-4 w-4 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>List</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'board'}
              onClick={() => handleSwitchViewMode('board')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                viewMode === 'board'
                  ? 'bg-white font-semibold text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
              }`}
            >
              <Kanban
                className="h-4 w-4 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Board</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white shadow-2xs transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 active:bg-slate-950"
          >
            <Plus
              className="h-4 w-4 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>New task</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <TaskStatusTabs
          value={status}
          counts={tasksQuery.data?.statusCounts}
          onChange={(nextStatus) => handleFilterChange('status', nextStatus)}
        />

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:w-64 sm:flex-initial">
            <label htmlFor="tasks-search" className="sr-only">
              Search tasks
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              id="tasks-search"
              type="text"
              enterKeyHint="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search tasks..."
              className="block h-11 w-full rounded-lg border border-slate-300 bg-white pr-10 pl-9 text-base text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none sm:text-sm"
            />
            {searchInput ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchInput('');
                  updateUrlParams({ q: null }, true);
                }}
                className="absolute top-1/2 right-0 inline-flex min-h-11 min-w-10 -translate-y-1/2 items-center justify-center rounded-r-lg text-slate-500 transition hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-slate-900"
              >
                <X
                  className="h-4 w-4 shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            ) : null}
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <AssigneeFilterSelect
              value={assigneeId}
              userOptions={userOptions}
              onChange={(nextValue) =>
                handleFilterChange('assigneeId', nextValue)
              }
            />

            <CustomSelect
              ariaLabel="Sort tasks by"
              listboxLabel="Sort options"
              value={sort}
              onChange={(nextSort) => handleFilterChange('sort', nextSort)}
              align="right"
              className="w-40"
              menuClassName="w-48"
              icon={<ArrowUpDown className="h-4 w-4" strokeWidth={1.75} />}
              options={TASK_SORT_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
            />
          </div>

          <div className="md:hidden">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-2xs transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <SlidersHorizontal
                className="h-4 w-4 shrink-0"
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
              <Plus
              className="h-4 w-4 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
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
            <div className="grid grid-cols-1 divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/70 shadow-2xs lg:grid-cols-3 lg:divide-x lg:divide-y-0">
              {BOARD_COLUMNS.map((column) => {
                const ColumnIcon = column.Icon;
                const columnTasks = groupedBoardTasks[column.status];
                const draggedTask = draggingTaskId
                  ? tasksData.items.find((item) => item.id === draggingTaskId)
                  : undefined;
                const isDropTarget =
                  dragOverStatus === column.status &&
                  Boolean(draggedTask) &&
                  draggedTask?.status !== column.status;

                return (
                  <section
                    key={column.status}
                    aria-label={`${column.title} column`}
                    onDragOver={(event) => {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                      if (dragOverStatus !== column.status) {
                        setDragOverStatus(column.status);
                      }
                    }}
                    onDragLeave={(event) => {
                      if (
                        !event.currentTarget.contains(
                          event.relatedTarget as Node,
                        )
                      ) {
                        setDragOverStatus((prev) =>
                          prev === column.status ? null : prev,
                        );
                      }
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      const droppedId =
                        event.dataTransfer.getData('text/plain') ||
                        draggingTaskId;
                      setDragOverStatus(null);
                      setDraggingTaskId(null);
                      if (!droppedId) {
                        return;
                      }
                      const task = tasksData.items.find(
                        (item) => item.id === droppedId,
                      );
                      if (
                        task &&
                        task.status !== column.status &&
                        canUpdateTaskStatus(user, task)
                      ) {
                        handleQuickStatusUpdate(
                          task.id,
                          task.status,
                          column.status,
                        );
                      }
                    }}
                    className={`flex min-h-64 flex-col transition-colors ${
                      isDropTarget ? column.dropClasses : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white/80 px-4 py-3">
                      <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-900 uppercase">
                        <span
                          className={`h-2 w-2 rounded-full ${column.dotClasses}`}
                          aria-hidden="true"
                        />
                        <ColumnIcon
                          className={`h-3.5 w-3.5 shrink-0 ${column.iconClasses}`}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>{column.title}</span>
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                        {columnTasks.length}
                      </span>
                    </div>

                    <div className="flex-1 p-3.5">
                      {columnTasks.length === 0 ? (
                        <div
                          className={`flex h-full min-h-32 items-center justify-center rounded-xl border border-dashed p-4 text-center text-xs transition ${
                            isDropTarget
                              ? 'border-slate-500 bg-white font-medium text-slate-900'
                              : 'border-slate-300/70 bg-white/50 text-slate-400'
                          }`}
                        >
                          {isDropTarget
                            ? `Drop here to move to ${column.title}`
                            : `No ${column.title.toLowerCase()} tasks`}
                        </div>
                      ) : (
                        <ul className="space-y-3">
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
                                isDragging={draggingTaskId === task.id}
                                onDragStart={(event) => {
                                  event.dataTransfer.setData(
                                    'text/plain',
                                    task.id,
                                  );
                                  event.dataTransfer.effectAllowed = 'move';
                                  setDraggingTaskId(task.id);
                                }}
                                onDragEnd={() => {
                                  setDraggingTaskId(null);
                                  setDragOverStatus(null);
                                }}
                                onOpenPreview={() => setPreviewTaskId(task.id)}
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
                    </div>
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

      {(() => {
        const previewTask = previewTaskId
          ? tasksData?.items.find((item) => item.id === previewTaskId)
          : undefined;
        if (!previewTask) {
          return null;
        }
        const canEditPreviewStatus = canUpdateTaskStatus(user, previewTask);
        const isUpdatingPreview =
          quickStatusMutation.isPending &&
          quickStatusMutation.variables?.id === previewTask.id;
        const previewOverdue = isTaskOverdue(
          previewTask.dueDate,
          previewTask.status,
        );

        return (
          <Modal
            open={true}
            title={previewTask.title}
            onClose={() => setPreviewTaskId(null)}
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {canEditPreviewStatus ? (
                  <StatusPillSelect
                    id={`preview-status-${previewTask.id}`}
                    value={previewTask.status}
                    disabled={isUpdatingPreview}
                    ariaLabel={`Update status for ${previewTask.title}`}
                    onChange={(nextStatus) =>
                      handleQuickStatusUpdate(
                        previewTask.id,
                        previewTask.status,
                        nextStatus,
                      )
                    }
                  />
                ) : (
                  <TaskStatusBadge status={previewTask.status} size="md" />
                )}
                <TaskPriorityBadge priority={previewTask.priority} size="md" />
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <p className="text-xs font-medium text-slate-500">
                  Description
                </p>
                {previewTask.description ? (
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                    {previewTask.description}
                  </p>
                ) : (
                  <p className="mt-1.5 text-sm italic text-slate-400">
                    No description provided.
                  </p>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 text-xs">
                <div>
                  <dt className="font-medium text-slate-500">Assignee</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {previewTask.assignee?.name ?? 'Unassigned'}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Due date</dt>
                  <dd
                    className={`mt-1 font-medium tabular-nums ${
                      previewOverdue ? 'text-rose-700' : 'text-slate-900'
                    }`}
                  >
                    {previewOverdue
                      ? `Overdue · ${formatShortDate(previewTask.dueDate)}`
                      : formatShortDate(previewTask.dueDate)}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Created by</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {previewTask.creator.name}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Comments</dt>
                  <dd className="mt-1 font-medium text-slate-900 tabular-nums">
                    {previewTask._count.comments}
                  </dd>
                </div>
              </dl>

              <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setPreviewTaskId(null)}
                  className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                >
                  Close
                </button>
                <Link
                  href={`/tasks/${previewTask.id}`}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white shadow-2xs transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                >
                  <span>Open full page</span>
                  <ExternalLink
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </div>
          </Modal>
        );
      })()}
    </section>
  );
}

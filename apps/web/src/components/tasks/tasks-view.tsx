'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  TaskPriorityBadge,
  TaskStatusBadge,
} from '@/components/tasks/task-badges';
import {
  MobileFilterDrawer,
  TaskFilterFields,
  type TaskFilterState,
} from '@/components/tasks/task-filters';
import {
  TaskFormModal,
  type TaskMutationPayload,
} from '@/components/tasks/task-form-modal';
import { ApiError, apiFetch } from '@/lib/api-client';
import {
  canUpdateTaskStatus,
  formatShortDate,
  TASK_SORT_OPTIONS,
  TASK_STATUS_OPTIONS,
} from '@/lib/task-helpers';
import { track } from '@/lib/tracker';
import type {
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

function parsePositiveInt(raw: string | null, fallback: number): number {
  if (!raw) {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
}

export function TasksView() {
  const { user } = useCurrentUser();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const page = parsePositiveInt(searchParams.get('page'), 1);
  const limit = Math.min(100, parsePositiveInt(searchParams.get('limit'), 10));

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

  const hasAnyFilterOrSearch = activeFilterCount > 0 || urlQuery.trim().length > 0;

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
        source: 'list',
      });
      queryClient.setQueryData(
        ['tasks', 'detail', updated.id],
        updated,
      );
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

  const handleClearAllFilters = () => {
    track('filter_applied', { filter: 'reset', value: 'all' });
    setSearchInput('');
    router.replace(pathname, { scroll: false });
  };

  const filterState: TaskFilterState = {
    status,
    priority,
    assigneeId,
    sort,
  };

  const userOptions = userOptionsQuery.data?.items ?? [];
  const tasksData = tasksQuery.data;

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

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 active:bg-slate-950"
        >
          New task
        </button>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor="tasks-search"
              className="block text-xs font-medium text-slate-700"
            >
              Search tasks
            </label>
            <div className="relative mt-1 flex items-center gap-2">
              <input
                id="tasks-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by title or description..."
                className="block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
              {searchInput ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    updateUrlParams({ q: null }, true);
                  }}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>

          <div className="md:hidden">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <span>Filters &amp; Sort</span>
              {activeFilterCount > 0 ? (
                <span className="inline-flex min-w-5 items-center justify-center rounded bg-slate-900 px-1.5 py-0.5 text-xs font-semibold text-white">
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

      <MobileFilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        filters={filterState}
        userOptions={userOptions}
        onChangeFilter={handleFilterChange}
        onResetFilters={handleClearAllFilters}
        hasActiveFilters={hasAnyFilterOrSearch}
      />

      {statusError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span>{statusError}</span>
          <button
            type="button"
            onClick={() => setStatusError(null)}
            className="text-xs font-semibold underline underline-offset-4"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {tasksQuery.isLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="space-y-3"
        >
          <p className="text-xs font-medium text-slate-600">
            Loading workspace tasks...
          </p>
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-200 bg-white p-4"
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
          className="rounded-lg border border-red-300 bg-red-50 p-5"
        >
          <h2 className="text-sm font-semibold text-red-900">
            Could not load tasks
          </h2>
          <p className="mt-1 text-sm text-red-800">
            {tasksQuery.error instanceof ApiError
              ? tasksQuery.error.message
              : 'A network error prevented loading your task list.'}
          </p>
          <button
            type="button"
            onClick={() => void tasksQuery.refetch()}
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-md border border-red-400 bg-white px-4 py-2 text-sm font-medium text-red-900 transition hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
          >
            Retry loading tasks
          </button>
        </div>
      ) : tasksData && tasksData.items.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center">
          <h2 className="text-base font-semibold text-slate-900">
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
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                Clear filters
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex min-h-11 items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Create task
            </button>
          </div>
        </div>
      ) : tasksData ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Showing {(tasksData.page - 1) * tasksData.limit + 1} to{' '}
              {Math.min(tasksData.page * tasksData.limit, tasksData.total)} of{' '}
              <strong className="font-semibold text-slate-900">
                {tasksData.total}
              </strong>{' '}
              tasks
            </span>
            <span>
              Page {tasksData.page} of {tasksData.totalPages}
            </span>
          </div>

          <ul className="space-y-3">
            {tasksData.items.map((task) => {
              const statusEditable = canUpdateTaskStatus(user, task);
              const isUpdatingThis =
                quickStatusMutation.isPending &&
                quickStatusMutation.variables?.id === task.id;

              return (
                <li
                  key={task.id}
                  className="rounded-lg border border-slate-200 bg-white p-4 transition hover:border-slate-300"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <TaskPriorityBadge priority={task.priority} />
                        {!statusEditable ? (
                          <TaskStatusBadge status={task.status} />
                        ) : null}
                        <span className="text-xs text-slate-600">
                          Due: {formatShortDate(task.dueDate)}
                        </span>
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

                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span>
                          Assignee:{' '}
                          <strong className="font-medium text-slate-800">
                            {task.assignee ? task.assignee.name : 'Unassigned'}
                          </strong>
                        </span>
                        <span>
                          Creator:{' '}
                          <strong className="font-medium text-slate-800">
                            {task.creator.name}
                          </strong>
                        </span>
                        <span>
                          Comments:{' '}
                          <strong className="font-medium text-slate-800">
                            {task._count.comments}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                      {statusEditable ? (
                        <div>
                          <label
                            htmlFor={`status-${task.id}`}
                            className="sr-only"
                          >
                            Update status for {task.title}
                          </label>
                          <select
                            id={`status-${task.id}`}
                            value={task.status}
                            disabled={isUpdatingThis}
                            onChange={(event) =>
                              quickStatusMutation.mutate({
                                id: task.id,
                                previousStatus: task.status,
                                nextStatus: event.target.value as TaskStatus,
                              })
                            }
                            className="min-h-11 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:opacity-60"
                          >
                            {TASK_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.value}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : null}

                      <Link
                        href={`/tasks/${task.id}`}
                        className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                      >
                        View details
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <nav
            aria-label="Tasks pagination"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3"
          >
            <span className="text-xs text-slate-600">
              Total {tasksData.total} {tasksData.total === 1 ? 'task' : 'tasks'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={tasksData.page <= 1}
                onClick={() =>
                  updateUrlParams(
                    {
                      page:
                        tasksData.page - 1 <= 1
                          ? null
                          : String(tasksData.page - 1),
                    },
                    false,
                  )
                }
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:bg-slate-50 disabled:text-slate-400"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={tasksData.page >= tasksData.totalPages}
                onClick={() =>
                  updateUrlParams({ page: String(tasksData.page + 1) }, false)
                }
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:bg-slate-50 disabled:text-slate-400"
              >
                Next
              </button>
            </div>
          </nav>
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

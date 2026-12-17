'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Clock,
  Pencil,
  Trash2,
  UserX,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  TaskPriorityBadge,
  TaskStatusBadge,
} from '@/components/tasks/task-badges';
import { TaskCommentsSection } from '@/components/tasks/task-comments';
import {
  TaskFormModal,
  type TaskMutationPayload,
} from '@/components/tasks/task-form-modal';
import { Modal } from '@/components/ui/modal';
import { StatusPillSelect } from '@/components/ui/status-pill-select';
import { ApiError, apiFetch } from '@/lib/api-client';
import {
  canEditOrDeleteTask,
  canUpdateTaskStatus,
  formatDateTime,
  formatShortDate,
  getInitials,
  isTaskOverdue,
  withViewTransition,
} from '@/lib/task-helpers';
import { track } from '@/lib/tracker';
import type { TaskItem, TaskStatus, UserOption } from '@/lib/types';
import { useCurrentUser } from '@/providers/auth-provider';

export function TaskDetailView({ taskId }: { taskId: string }) {
  const { user } = useCurrentUser();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const taskQuery = useQuery({
    queryKey: ['tasks', 'detail', taskId],
    queryFn: () => apiFetch<TaskItem>(`/tasks/${taskId}`),
  });

  const userOptionsQuery = useQuery({
    queryKey: ['users', 'options'],
    queryFn: () => apiFetch<{ items: UserOption[] }>('/users/options'),
    staleTime: 60_000,
  });

  const statusMutation = useMutation({
    mutationFn: ({
      previousStatus,
      nextStatus,
    }: {
      previousStatus: TaskStatus;
      nextStatus: TaskStatus;
    }) =>
      apiFetch<TaskItem>(`/tasks/${taskId}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      }).then((updated) => ({ updated, previousStatus })),
    onSuccess: async ({ updated, previousStatus }) => {
      setActionError(null);
      track('task_status_changed', {
        taskId: updated.id,
        fromStatus: previousStatus,
        toStatus: updated.status,
        source: 'detail',
      });
      queryClient.setQueryData(['tasks', 'detail', taskId], updated);
      await queryClient.invalidateQueries({ queryKey: ['tasks', 'list'] });
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else {
        setActionError('Could not update task status.');
      }
    },
  });

  const editMutation = useMutation({
    mutationFn: ({
      previousStatus,
      payload,
    }: {
      previousStatus: TaskStatus;
      payload: TaskMutationPayload;
    }) =>
      apiFetch<TaskItem>(`/tasks/${taskId}`, {
        method: 'PATCH',
        body: payload,
      }).then((updated) => ({ updated, previousStatus })),
    onSuccess: async ({ updated, previousStatus }) => {
      setActionError(null);
      track('task_updated', {
        taskId: updated.id,
        status: updated.status,
        priority: updated.priority,
      });
      if (updated.status !== previousStatus) {
        track('task_status_changed', {
          taskId: updated.id,
          fromStatus: previousStatus,
          toStatus: updated.status,
          source: 'edit_modal',
        });
      }
      queryClient.setQueryData(['tasks', 'detail', taskId], updated);
      await queryClient.invalidateQueries({ queryKey: ['tasks', 'list'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ deleted: boolean; id: string }>(`/tasks/${taskId}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      track('task_deleted', { taskId });
      await queryClient.invalidateQueries({ queryKey: ['tasks'] });
      router.replace('/tasks');
    },
    onError: (err) => {
      setDeleteOpen(false);
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else {
        setActionError('Could not delete task.');
      }
    },
  });

  if (taskQuery.isLoading) {
    return (
      <div
        role="status"
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
      >
        <p className="text-xs font-medium text-slate-600">
          Loading task details...
        </p>
        <div className="h-7 w-1/2 rounded bg-slate-200" />
        <div className="h-4 w-3/4 rounded bg-slate-100" />
        <div className="h-20 w-full rounded bg-slate-100" />
      </div>
    );
  }

  if (taskQuery.isError || !taskQuery.data) {
    const err = taskQuery.error;
    const isForbidden = err instanceof ApiError && err.statusCode === 403;
    const isNotFound = err instanceof ApiError && err.statusCode === 404;

    return (
      <div
        role="alert"
        className="rounded-xl border border-red-300 bg-red-50 p-6"
      >
        <div className="flex items-center gap-2">
          <AlertCircle
            className="h-5 w-5 text-red-800"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h1 className="text-lg font-semibold text-red-900">
            {isForbidden
              ? 'Access restricted'
              : isNotFound
                ? 'Task not found'
                : 'Unable to load task'}
          </h1>
        </div>
        <p className="mt-1.5 text-sm text-red-800">
          {err instanceof ApiError
            ? err.message
            : 'A network error prevented loading this task.'}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link
            href="/tasks"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Back to tasks</span>
          </Link>
          {!isForbidden && !isNotFound ? (
            <button
              type="button"
              onClick={() => void taskQuery.refetch()}
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-red-400 bg-white px-4 py-2 text-sm font-medium text-red-900 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
            >
              Retry
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  const task = taskQuery.data;
  const allowFullEdit = canEditOrDeleteTask(user, task);
  const allowStatusEdit = canUpdateTaskStatus(user, task);
  const overdue = isTaskOverdue(task.dueDate, task.status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tasks"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Back to tasks</span>
        </Link>

        {allowFullEdit ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-800 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <Pencil className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Edit task</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-white px-3.5 py-1.5 text-sm font-medium text-red-700 transition hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Delete task</span>
            </button>
          </div>
        ) : null}
      </div>

      {actionError ? (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {actionError}
        </div>
      ) : null}

      <article className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <TaskPriorityBadge priority={task.priority} />
              {!allowStatusEdit ? (
                <TaskStatusBadge status={task.status} />
              ) : null}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {task.title}
            </h1>
          </div>

          {allowStatusEdit ? (
            <div className="shrink-0">
              <span className="mb-1 block text-xs font-medium text-slate-600 sm:text-right">
                Status
              </span>
              <StatusPillSelect
                id="detail-task-status"
                value={task.status}
                disabled={statusMutation.isPending}
                ariaLabel={`Update status for ${task.title}`}
                onChange={(nextStatus) =>
                  withViewTransition(() =>
                    statusMutation.mutate({
                      previousStatus: task.status,
                      nextStatus,
                    }),
                  )
                }
              />
            </div>
          ) : null}
        </div>

        <div className="mt-5">
          <h2 className="text-xs font-semibold tracking-wider text-slate-600 uppercase">
            Description
          </h2>
          {task.description ? (
            <p className="mt-2 max-w-prose text-sm leading-relaxed whitespace-pre-wrap text-slate-800">
              {task.description}
            </p>
          ) : (
            <p className="mt-2 text-sm text-slate-500 italic">
              No description provided for this task.
            </p>
          )}
        </div>

        <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-slate-500">Assignee</dt>
            <dd className="mt-1.5 flex items-center gap-2 font-medium text-slate-900">
              {task.assignee ? (
                <>
                  <span
                    aria-hidden="true"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[10px] font-semibold text-white"
                  >
                    {getInitials(task.assignee.name)}
                  </span>
                  <span className="truncate">{task.assignee.name}</span>
                </>
              ) : (
                <>
                  <UserX
                    className="h-4 w-4 shrink-0 text-slate-400"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="text-slate-500">Unassigned</span>
                </>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-slate-500">Created by</dt>
            <dd className="mt-1.5 flex items-center gap-2 font-medium text-slate-900">
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 font-mono text-[10px] font-semibold text-slate-800"
              >
                {getInitials(task.creator.name)}
              </span>
              <span className="truncate">{task.creator.name}</span>
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-slate-500">Due date</dt>
            <dd className="mt-1.5 font-medium tabular-nums">
              {overdue ? (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-900">
                  <AlertTriangle
                    className="h-3.5 w-3.5 shrink-0 text-rose-700"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Overdue · {formatShortDate(task.dueDate)}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-slate-900">
                  <Calendar
                    className="h-4 w-4 shrink-0 text-slate-400"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{formatShortDate(task.dueDate)}</span>
                </span>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-slate-500">Last updated</dt>
            <dd className="mt-1.5 inline-flex items-center gap-1.5 font-medium text-slate-900 tabular-nums">
              <Clock
                className="h-4 w-4 shrink-0 text-slate-400"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{formatDateTime(task.updatedAt)}</span>
            </dd>
          </div>
        </dl>

        <p className="mt-4 text-xs text-slate-500 tabular-nums">
          Created {formatDateTime(task.createdAt)}
        </p>
      </article>

      <TaskCommentsSection taskId={task.id} />

      {allowFullEdit ? (
        <>
          <TaskFormModal
            open={editOpen}
            mode="edit"
            initialTask={task}
            userOptions={userOptionsQuery.data?.items ?? []}
            onClose={() => setEditOpen(false)}
            onSubmitTask={async (payload) => {
              await editMutation.mutateAsync({
                previousStatus: task.status,
                payload,
              });
            }}
          />

          <Modal
            open={deleteOpen}
            onClose={() => setDeleteOpen(false)}
            title="Delete this task?"
            description="Deleting a task permanently removes it and all associated comments."
          >
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800">
                <strong className="font-semibold text-slate-900">
                  {task.title}
                </strong>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteOpen(false)}
                  disabled={deleteMutation.isPending}
                  className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate()}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900 disabled:bg-red-400"
                >
                  <Trash2
                    className="h-4 w-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    {deleteMutation.isPending
                      ? 'Deleting...'
                      : 'Confirm delete'}
                  </span>
                </button>
              </div>
            </div>
          </Modal>
        </>
      ) : null}
    </div>
  );
}

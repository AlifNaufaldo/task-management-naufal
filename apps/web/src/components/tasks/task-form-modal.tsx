'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Modal } from '@/components/ui/modal';
import { ApiError } from '@/lib/api-client';
import {
  fromDateInputValue,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  toDateInputValue,
} from '@/lib/task-helpers';
import type { TaskItem, TaskPriority, TaskStatus, UserOption } from '@/lib/types';

export const taskFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters'),
  description: z
    .string()
    .max(5000, 'Description must be at most 5000 characters'),
  status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  dueDate: z.string(),
  assigneeId: z.string(),
});

export type TaskFormValues = z.infer<typeof taskFormSchema>;

export type TaskMutationPayload = {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  assigneeId: string | null;
};

export function TaskFormModal({
  open,
  mode,
  initialTask,
  userOptions,
  onClose,
  onSubmitTask,
}: {
  open: boolean;
  mode: 'create' | 'edit';
  initialTask?: TaskItem;
  userOptions: UserOption[];
  onClose: () => void;
  onSubmitTask: (payload: TaskMutationPayload) => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: {
      title: initialTask?.title ?? '',
      description: initialTask?.description ?? '',
      status: initialTask?.status ?? 'TODO',
      priority: initialTask?.priority ?? 'MEDIUM',
      dueDate: toDateInputValue(initialTask?.dueDate ?? null),
      assigneeId: initialTask?.assigneeId ?? '',
    },
  });

  useEffect(() => {
    if (open) {
      setServerError(null);
      reset({
        title: initialTask?.title ?? '',
        description: initialTask?.description ?? '',
        status: initialTask?.status ?? 'TODO',
        priority: initialTask?.priority ?? 'MEDIUM',
        dueDate: toDateInputValue(initialTask?.dueDate ?? null),
        assigneeId: initialTask?.assigneeId ?? '',
      });
    }
  }, [open, initialTask, reset]);

  const submitHandler = async (values: TaskFormValues) => {
    setServerError(null);
    try {
      await onSubmitTask({
        title: values.title.trim(),
        description: values.description,
        status: values.status,
        priority: values.priority,
        dueDate: fromDateInputValue(values.dueDate),
        assigneeId: values.assigneeId.trim() ? values.assigneeId.trim() : null,
      });
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to save task. Please try again.');
      }
    }
  };

  const idPrefix = mode === 'create' ? 'create-task' : 'edit-task';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'Create new task' : 'Edit task details'}
      description={
        mode === 'create'
          ? 'Define clear deliverables, priority, and ownership.'
          : 'Update task details, due date, or assigned owner.'
      }
    >
      {serverError ? (
        <div
          role="alert"
          className="mb-4 rounded-md border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          {serverError}
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit(submitHandler)}
        noValidate
        className="space-y-4"
      >
        <div>
          <label
            htmlFor={`${idPrefix}-title`}
            className="block text-sm font-medium text-slate-800"
          >
            Title
          </label>
          <input
            id={`${idPrefix}-title`}
            type="text"
            placeholder="Summarize the work item"
            aria-invalid={Boolean(errors.title)}
            aria-describedby={
              errors.title ? `${idPrefix}-title-error` : undefined
            }
            {...register('title')}
            className="mt-1.5 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
          {errors.title ? (
            <p
              id={`${idPrefix}-title-error`}
              className="mt-1.5 text-xs text-red-700"
            >
              {errors.title.message}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-description`}
            className="block text-sm font-medium text-slate-800"
          >
            Description
          </label>
          <textarea
            id={`${idPrefix}-description`}
            rows={4}
            placeholder="Include acceptance criteria or implementation notes..."
            aria-invalid={Boolean(errors.description)}
            aria-describedby={
              errors.description ? `${idPrefix}-description-error` : undefined
            }
            {...register('description')}
            className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
          {errors.description ? (
            <p
              id={`${idPrefix}-description-error`}
              className="mt-1.5 text-xs text-red-700"
            >
              {errors.description.message}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-status`}
              className="block text-sm font-medium text-slate-800"
            >
              Status
            </label>
            <select
              id={`${idPrefix}-status`}
              {...register('status')}
              className="mt-1.5 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              {TASK_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} ({opt.value})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-priority`}
              className="block text-sm font-medium text-slate-800"
            >
              Priority
            </label>
            <select
              id={`${idPrefix}-priority`}
              {...register('priority')}
              className="mt-1.5 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              {TASK_PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} ({opt.value})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-due-date`}
              className="block text-sm font-medium text-slate-800"
            >
              Due date
            </label>
            <input
              id={`${idPrefix}-due-date`}
              type="date"
              {...register('dueDate')}
              className="mt-1.5 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-assignee`}
              className="block text-sm font-medium text-slate-800"
            >
              Assignee
            </label>
            <select
              id={`${idPrefix}-assignee`}
              {...register('assigneeId')}
              className="mt-1.5 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              <option value="">Unassigned</option>
              {userOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:text-slate-400"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:bg-slate-400"
          >
            {isSubmitting
              ? 'Saving...'
              : mode === 'create'
                ? 'Create task'
                : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

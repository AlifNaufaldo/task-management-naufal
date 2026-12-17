import type { AuthUser, TaskItem, TaskPriority, TaskStatus } from '@/lib/types';

export const TASK_STATUS_OPTIONS: Array<{ value: TaskStatus; label: string }> = [
  { value: 'TODO', label: 'To Do' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'DONE', label: 'Done' },
];

export const TASK_PRIORITY_OPTIONS: Array<{ value: TaskPriority; label: string }> = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
];

export const TASK_SORT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'createdAt:desc', label: 'Newest' },
  { value: 'createdAt:asc', label: 'Oldest' },
  { value: 'dueDate:asc', label: 'Due date' },
  { value: 'priority:desc', label: 'Priority' },
  { value: 'status:asc', label: 'Status' },
  { value: 'title:asc', label: 'Title' },
];

export const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  DONE: 'Done',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
};

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function isTaskOverdue(
  dueDate: string | null,
  status: TaskStatus,
  now: Date = new Date(),
): boolean {
  if (!dueDate || status === 'DONE') {
    return false;
  }
  const parsed = new Date(dueDate);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  return parsed.getTime() < now.getTime();
}

export function withViewTransition(callback: () => void): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    callback();
    return;
  }

  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const docWithTransition = document as Document & {
    startViewTransition?: (cb: () => void) => unknown;
  };

  if (!prefersReducedMotion && typeof docWithTransition.startViewTransition === 'function') {
    docWithTransition.startViewTransition(callback);
    return;
  }

  callback();
}

export function canUpdateTaskStatus(
  user: AuthUser,
  task: Pick<TaskItem, 'creatorId' | 'assigneeId'>,
): boolean {
  return (
    user.role === 'ADMIN' ||
    task.creatorId === user.id ||
    task.assigneeId === user.id
  );
}

export function canEditOrDeleteTask(
  user: AuthUser,
  task: Pick<TaskItem, 'creatorId'>,
): boolean {
  return user.role === 'ADMIN' || task.creatorId === user.id;
}

export function canMutateComment(
  user: AuthUser,
  authorId: string,
): boolean {
  return user.role === 'ADMIN' || authorId === user.id;
}

export function formatShortDate(isoDate: string | null): string {
  if (!isoDate) {
    return 'No due date';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return 'No due date';
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatDateTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function toDateInputValue(isoDate: string | null): string {
  if (!isoDate) {
    return '';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toISOString().slice(0, 10);
}

export function fromDateInputValue(dateInput: string): string | null {
  const trimmed = dateInput.trim();
  if (!trimmed) {
    return null;
  }
  return `${trimmed}T17:00:00.000Z`;
}

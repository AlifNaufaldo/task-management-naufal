import type { TaskPriority, TaskStatus } from '@/lib/types';

const STATUS_STYLES: Record<TaskStatus, { label: string; classes: string }> = {
  TODO: {
    label: 'TODO',
    classes: 'border-slate-300 bg-slate-100 text-slate-800',
  },
  IN_PROGRESS: {
    label: 'IN_PROGRESS',
    classes: 'border-sky-300 bg-sky-50 text-sky-900',
  },
  DONE: {
    label: 'DONE',
    classes: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  },
};

const PRIORITY_STYLES: Record<
  TaskPriority,
  { label: string; classes: string }
> = {
  LOW: {
    label: 'LOW',
    classes: 'border-slate-300 bg-white text-slate-700',
  },
  MEDIUM: {
    label: 'MEDIUM',
    classes: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  HIGH: {
    label: 'HIGH',
    classes: 'border-red-300 bg-red-50 text-red-900',
  },
};

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const meta = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold tracking-tight ${meta.classes}`}
    >
      {meta.label}
    </span>
  );
}

export function TaskPriorityBadge({ priority }: { priority: TaskPriority }) {
  const meta = PRIORITY_STYLES[priority];
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold tracking-tight ${meta.classes}`}
    >
      {meta.label}
    </span>
  );
}

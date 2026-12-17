import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  CircleDashed,
  Clock,
  Equal,
  type LucideIcon,
} from 'lucide-react';
import type { TaskPriority, TaskStatus } from '@/lib/types';

const STATUS_STYLES: Record<
  TaskStatus,
  { label: string; Icon: LucideIcon; classes: string; iconClasses: string }
> = {
  TODO: {
    label: 'To Do',
    Icon: CircleDashed,
    classes: 'border-slate-300 bg-slate-100/90 text-slate-800',
    iconClasses: 'text-slate-600',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    Icon: Clock,
    classes: 'border-sky-300 bg-sky-50 text-sky-900',
    iconClasses: 'text-sky-600',
  },
  DONE: {
    label: 'Done',
    Icon: CheckCircle2,
    classes: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    iconClasses: 'text-emerald-600',
  },
};

const PRIORITY_STYLES: Record<
  TaskPriority,
  { label: string; Icon: LucideIcon; classes: string; iconClasses: string }
> = {
  LOW: {
    label: 'Low',
    Icon: ArrowDown,
    classes: 'border-slate-300 bg-white text-slate-700',
    iconClasses: 'text-slate-500',
  },
  MEDIUM: {
    label: 'Medium',
    Icon: Equal,
    classes: 'border-amber-300 bg-amber-50 text-amber-900',
    iconClasses: 'text-amber-700',
  },
  HIGH: {
    label: 'High',
    Icon: ArrowUp,
    classes: 'border-rose-300 bg-rose-50 text-rose-900',
    iconClasses: 'text-rose-700',
  },
};

export function TaskStatusBadge({
  status,
  size = 'sm',
}: {
  status: TaskStatus;
  size?: 'sm' | 'md';
}) {
  const meta = STATUS_STYLES[status];
  const Icon = meta.Icon;
  const sizeClasses =
    size === 'md'
      ? 'h-11 gap-2 rounded-lg px-3 text-xs font-semibold'
      : 'gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold';
  const iconSize = size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  return (
    <span
      className={`inline-flex items-center border tracking-tight ${sizeClasses} ${meta.classes}`}
    >
      <Icon
        className={`${iconSize} shrink-0 ${meta.iconClasses}`}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span>{meta.label}</span>
    </span>
  );
}

export function TaskPriorityBadge({
  priority,
  size = 'sm',
}: {
  priority: TaskPriority;
  size?: 'sm' | 'md';
}) {
  const meta = PRIORITY_STYLES[priority];
  const Icon = meta.Icon;
  const sizeClasses =
    size === 'md'
      ? 'h-11 gap-2 rounded-lg px-3 text-xs font-semibold'
      : 'gap-1 rounded-md px-2 py-0.5 text-xs font-semibold';
  const iconSize = size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  return (
    <span
      className={`inline-flex items-center border tracking-tight ${sizeClasses} ${meta.classes}`}
    >
      <Icon
        className={`${iconSize} shrink-0 ${meta.iconClasses}`}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span>{meta.label}</span>
    </span>
  );
}

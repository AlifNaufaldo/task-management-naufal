'use client';

import {
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Clock,
  Loader2,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { TASK_STATUS_OPTIONS } from '@/lib/task-helpers';
import type { TaskStatus } from '@/lib/types';

const STATUS_META: Record<
  TaskStatus,
  {
    label: string;
    Icon: LucideIcon;
    triggerClasses: string;
    dotClasses: string;
  }
> = {
  TODO: {
    label: 'To Do',
    Icon: CircleDashed,
    triggerClasses:
      'border-slate-300 bg-slate-100/90 text-slate-800 hover:border-slate-400 hover:bg-slate-200/70',
    dotClasses: 'text-slate-600',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    Icon: Clock,
    triggerClasses:
      'border-sky-300 bg-sky-50 text-sky-900 hover:border-sky-400 hover:bg-sky-100/80',
    dotClasses: 'text-sky-600',
  },
  DONE: {
    label: 'Done',
    Icon: CheckCircle2,
    triggerClasses:
      'border-emerald-300 bg-emerald-50 text-emerald-900 hover:border-emerald-400 hover:bg-emerald-100/80',
    dotClasses: 'text-emerald-600',
  },
};

export function StatusPillSelect({
  id,
  value,
  onChange,
  disabled = false,
  ariaLabel,
  align = 'right',
}: {
  id?: string;
  value: TaskStatus;
  onChange: (nextStatus: TaskStatus) => void;
  disabled?: boolean;
  ariaLabel: string;
  align?: 'left' | 'right';
}) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(
      0,
      TASK_STATUS_OPTIONS.findIndex((item) => item.value === value),
    ),
  );

  useEffect(() => {
    const idx = TASK_STATUS_OPTIONS.findIndex((item) => item.value === value);
    if (idx >= 0) {
      setActiveIndex(idx);
    }
  }, [value]);

  useEffect(() => {
    if (!open) {
      return;
    }

    optionRefs.current[activeIndex]?.focus();

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open, activeIndex]);

  const currentMeta = STATUS_META[value];
  const CurrentIcon = currentMeta.Icon;

  const commitSelection = (nextStatus: TaskStatus) => {
    setOpen(false);
    triggerRef.current?.focus();
    if (nextStatus !== value) {
      onChange(nextStatus);
    }
  };

  const openMenuAt = (index: number) => {
    if (disabled) {
      return;
    }
    setActiveIndex(index);
    setOpen(true);
  };

  const currentIndex = Math.max(
    0,
    TASK_STATUS_OPTIONS.findIndex((item) => item.value === value),
  );

  return (
    <div
      ref={containerRef}
      className={`relative inline-block text-left ${open ? 'z-30' : ''}`}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            openMenuAt(currentIndex);
          }
        }}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            openMenuAt(
              open
                ? (activeIndex + 1) % TASK_STATUS_OPTIONS.length
                : currentIndex,
            );
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            openMenuAt(
              open
                ? (activeIndex - 1 + TASK_STATUS_OPTIONS.length) %
                    TASK_STATUS_OPTIONS.length
                : currentIndex,
            );
          } else if (event.key === 'Escape' && open) {
            event.preventDefault();
            setOpen(false);
          }
        }}
        className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold tracking-tight transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60 ${currentMeta.triggerClasses}`}
      >
        <CurrentIcon
          className={`h-3.5 w-3.5 shrink-0 ${currentMeta.dotClasses}`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span>{currentMeta.label}</span>
        {disabled ? (
          <Loader2
            className="h-3.5 w-3.5 shrink-0 animate-spin opacity-75"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        ) : (
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 opacity-75 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        )}
      </button>

      {open ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute z-30 mt-1.5 min-w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-lg ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
              triggerRef.current?.focus();
            } else if (event.key === 'ArrowDown') {
              event.preventDefault();
              const next = (activeIndex + 1) % TASK_STATUS_OPTIONS.length;
              setActiveIndex(next);
              optionRefs.current[next]?.focus();
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              const prev =
                (activeIndex - 1 + TASK_STATUS_OPTIONS.length) %
                TASK_STATUS_OPTIONS.length;
              setActiveIndex(prev);
              optionRefs.current[prev]?.focus();
            } else if (event.key === 'Home') {
              event.preventDefault();
              setActiveIndex(0);
              optionRefs.current[0]?.focus();
            } else if (event.key === 'End') {
              event.preventDefault();
              const last = TASK_STATUS_OPTIONS.length - 1;
              setActiveIndex(last);
              optionRefs.current[last]?.focus();
            } else if (event.key === 'Tab') {
              setOpen(false);
            }
          }}
        >
          {TASK_STATUS_OPTIONS.map((option, index) => {
            const meta = STATUS_META[option.value];
            const OptionIcon = meta.Icon;
            const selected = option.value === value;
            return (
              <button
                key={option.value}
                ref={(el) => {
                  optionRefs.current[index] = el;
                }}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => commitSelection(option.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    commitSelection(option.value);
                  }
                }}
                className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-slate-900 ${
                  selected
                    ? 'bg-slate-100 font-semibold text-slate-900'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <OptionIcon
                    className={`h-3.5 w-3.5 ${meta.dotClasses}`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{meta.label}</span>
                </span>
                {selected ? (
                  <Check
                    className="h-3.5 w-3.5 text-slate-900"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

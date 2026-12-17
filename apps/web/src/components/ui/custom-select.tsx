'use client';

import { Check, ChevronDown } from 'lucide-react';
import {
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

export type CustomSelectOption = {
  value: string;
  label: string;
  dotClassName?: string;
  mono?: boolean;
};

export function CustomSelect({
  id,
  ariaLabel,
  listboxLabel,
  value,
  options,
  onChange,
  placeholder = 'Select...',
  icon,
  highlightWhenSet = false,
  align = 'left',
  className = '',
  menuClassName = 'w-56',
  disabled = false,
}: {
  id?: string;
  ariaLabel: string;
  listboxLabel?: string;
  value: string;
  options: CustomSelectOption[];
  onChange: (nextValue: string) => void;
  placeholder?: string;
  icon?: ReactNode;
  highlightWhenSet?: boolean;
  align?: 'left' | 'right';
  className?: string;
  menuClassName?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const selectedOption = options.find((opt) => opt.value === value);
  const displayLabel = selectedOption?.label ?? placeholder;
  const isHighlighted = highlightWhenSet && Boolean(value);

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex h-11 items-center justify-between gap-2 rounded-lg border px-3 text-sm font-medium whitespace-nowrap shadow-2xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60 ${
          open || isHighlighted
            ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
        } ${className}`.trim()}
      >
        <span className="inline-flex min-w-0 items-center gap-2 truncate">
          {icon ? (
            <span className="shrink-0" aria-hidden="true">
              {icon}
            </span>
          ) : null}
          {selectedOption?.dotClassName ? (
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${selectedOption.dotClassName}`}
              aria-hidden="true"
            />
          ) : null}
          <span
            className={`truncate ${selectedOption?.mono ? 'font-mono text-xs' : ''}`}
          >
            {displayLabel}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 opacity-75 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={listboxLabel ?? ariaLabel}
          className={`absolute z-30 mt-1.5 max-h-60 overflow-y-auto overscroll-contain rounded-xl border border-slate-200/90 bg-white p-1 shadow-lg ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${menuClassName}`.trim()}
        >
          {options.map((option) => {
            const selected = value === option.value;
            return (
              <li
                key={option.value || '__empty__'}
                role="option"
                aria-selected={selected}
              >
                <button
                  type="button"
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${
                    selected
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="inline-flex min-w-0 items-center gap-2 truncate">
                    {option.dotClassName ? (
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${option.dotClassName}`}
                        aria-hidden="true"
                      />
                    ) : null}
                    <span
                      className={`truncate ${option.mono ? 'font-mono' : ''}`}
                    >
                      {option.label}
                    </span>
                  </span>
                  {selected ? (
                    <Check
                      className="h-4 w-4 shrink-0"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

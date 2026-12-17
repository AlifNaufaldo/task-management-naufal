import { ChevronDown } from 'lucide-react';
import { type ComponentPropsWithoutRef, forwardRef } from 'react';

export type SelectFieldProps = ComponentPropsWithoutRef<'select'> & {
  wrapperClassName?: string;
};

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(
  function SelectField(
    { className = '', wrapperClassName = '', children, ...props },
    ref,
  ) {
    return (
      <div className={`relative ${wrapperClassName}`.trim()}>
        <select
          ref={ref}
          {...props}
          className={`block min-h-11 w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pr-10 pl-3 text-base text-slate-900 transition focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 sm:text-sm ${className}`.trim()}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-500"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </div>
    );
  },
);

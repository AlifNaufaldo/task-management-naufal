import { ArrowRight, Compass, Layers } from 'lucide-react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-4 py-12 pb-20 text-center focus:outline-none sm:px-6"
    >
      <div className="w-full rounded-xl border border-slate-200/90 bg-white p-8 shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800">
          <Compass className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <p className="mt-4 font-mono text-xs font-semibold tracking-wider text-slate-500 uppercase tabular-nums">
          Error 404
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
          Page not found in workspace
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          The route you requested does not exist or may have been moved. Return
          to your task board to continue working.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/tasks"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <Layers className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Return to workspace</span>
            <ArrowRight
              className="h-4 w-4"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </main>
  );
}

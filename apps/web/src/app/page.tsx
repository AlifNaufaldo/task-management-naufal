import { ArrowRight, Layers } from 'lucide-react';
import Link from 'next/link';

export default function HomePage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto flex min-h-dvh max-w-3xl flex-col items-start justify-center px-6 pb-20 focus:outline-none"
    >
      <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-2xs">
        <Layers className="h-3.5 w-3.5 text-slate-900" strokeWidth={1.75} aria-hidden="true" />
        <span>Operational Workspace</span>
      </div>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
        Task Management Platform
      </h1>
      <p className="mt-2.5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-sm">
        Sign in to view your assigned work, coordinate priorities across list
        and board views, or inspect workspace activity.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <span>Sign in</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </Link>
        <Link
          href="/register"
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          Create account
        </Link>
      </div>
    </main>
  );
}

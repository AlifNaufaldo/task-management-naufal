import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Event Analytics | Task Management Platform',
};

export default function AdminEventsPage() {
  return (
    <section aria-labelledby="events-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="events-heading"
            className="text-2xl font-semibold tracking-tight text-slate-900"
          >
            Event Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Activity timeline and client telemetry log.
          </p>
        </div>
        <Link
          href="/tasks"
          className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          Back to tasks
        </Link>
      </div>
    </section>
  );
}

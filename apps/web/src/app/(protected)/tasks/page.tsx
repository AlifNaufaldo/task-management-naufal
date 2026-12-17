import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Tasks | Task Management Platform',
};

export default function TasksPage() {
  return (
    <section aria-labelledby="tasks-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="tasks-heading"
            className="text-2xl font-semibold tracking-tight text-slate-900"
          >
            Workspace Tasks
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track assigned work, status transitions, and team priorities.
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <p className="text-sm text-slate-700">
          Authenticated workspace ready. Select or filter tasks from your list.
        </p>
      </div>
    </section>
  );
}

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TasksView } from '@/components/tasks/tasks-view';

export const metadata: Metadata = {
  title: 'Tasks | Task Management Platform',
};

export default function TasksPage() {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-600"
        >
          Loading workspace tasks...
        </div>
      }
    >
      <TasksView />
    </Suspense>
  );
}

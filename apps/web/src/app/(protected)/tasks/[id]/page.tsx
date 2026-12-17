import type { Metadata } from 'next';
import { TaskDetailView } from '@/components/tasks/task-detail-view';

export const metadata: Metadata = {
  title: 'Task Details | Task Management Platform',
};

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TaskDetailView taskId={id} />;
}

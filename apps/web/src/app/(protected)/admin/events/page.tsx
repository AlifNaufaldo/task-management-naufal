import type { Metadata } from 'next';
import { AdminEventsView } from '@/components/events/admin-events-view';

export const metadata: Metadata = {
  title: 'Event Analytics | Task Management Platform',
};

export default function AdminEventsPage() {
  return <AdminEventsView />;
}

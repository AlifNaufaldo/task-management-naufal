import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { EventTrackerProvider } from '@/providers/event-tracker-provider';
import { QueryProvider } from '@/providers/query-provider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Task Management Platform',
  description: 'Team task tracking and operational activity platform',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased selection:bg-slate-900 selection:text-white">
        <QueryProvider>
          <EventTrackerProvider>{children}</EventTrackerProvider>
        </QueryProvider>
      </body>
    </html>
  );
}

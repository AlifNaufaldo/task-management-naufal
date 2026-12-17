'use client';

import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useRef } from 'react';
import { EventDebugPanel } from '@/components/events/event-debug-panel';
import { track } from '@/lib/tracker';

export function EventTrackerProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const lastTrackedPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || lastTrackedPathRef.current === pathname) {
      return;
    }
    lastTrackedPathRef.current = pathname;
    track('page_view', { path: pathname });
  }, [pathname]);

  return (
    <>
      {children}
      <EventDebugPanel />
    </>
  );
}

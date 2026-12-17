'use client';

import { useState, useSyncExternalStore } from 'react';
import {
  clearTrackedHistory,
  eventTracker,
  flushEventsNow,
  type TrackedEventStatus,
} from '@/lib/tracker';

const STATUS_BADGE_CLASSES: Record<TrackedEventStatus, string> = {
  queued: 'border-amber-300 bg-amber-50 text-amber-900',
  sent: 'border-sky-300 bg-sky-50 text-sky-900',
  acknowledged: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  failed: 'border-red-300 bg-red-50 text-red-900',
};

export function EventDebugPanel() {
  const snapshot = useSyncExternalStore(
    eventTracker.subscribe,
    eventTracker.getSnapshot,
    eventTracker.getServerSnapshot,
  );
  const [expanded, setExpanded] = useState(false);

  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  return (
    <aside
      aria-label="Client event telemetry inspector"
      className="fixed right-4 bottom-4 z-40 max-w-sm"
    >
      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-medium text-white shadow-md transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <span>Telemetry Queue</span>
          <span className="rounded bg-slate-700 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
            {snapshot.queuedCount + snapshot.inFlightCount} pending /{' '}
            {snapshot.entries.length} logged
          </span>
        </button>
      ) : (
        <div className="w-[calc(100vw-2rem)] max-w-sm rounded-lg border border-slate-300 bg-white shadow-lg">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-3.5 py-2.5 text-white">
            <div>
              <h2 className="text-xs font-semibold tracking-tight">
                Dev Event Queue
              </h2>
              <p className="text-[11px] text-slate-300">
                {snapshot.queuedCount} queued, {snapshot.inFlightCount} in flight
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void flushEventsNow()}
                disabled={snapshot.queuedCount === 0}
                className="inline-flex min-h-8 items-center rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-medium text-white transition hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-40"
              >
                Flush now
              </button>
              <button
                type="button"
                onClick={() => clearTrackedHistory()}
                className="inline-flex min-h-8 items-center rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-medium text-white transition hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Collapse event debug panel"
                className="inline-flex min-h-8 items-center rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-medium text-white transition hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Hide
              </button>
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto p-2.5">
            {snapshot.entries.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                No events recorded in this tab yet. Navigate or mutate a task to inspect batches.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {snapshot.entries.map((entry) => (
                  <li
                    key={entry.eventId}
                    className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] text-slate-500">
                          {entry.eventId.slice(0, 8)}
                        </span>
                        <span className="truncate font-semibold text-slate-900">
                          {entry.name}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${STATUS_BADGE_CLASSES[entry.status]}`}
                    >
                      {entry.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}

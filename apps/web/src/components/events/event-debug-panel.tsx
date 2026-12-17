'use client';

import { Activity, Send, Trash2, X } from 'lucide-react';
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

  const pendingCount = snapshot.queuedCount + snapshot.inFlightCount;

  return (
    <aside
      aria-label="Client event telemetry inspector"
      className="fixed bottom-4 left-16 z-40 max-w-sm sm:left-16"
    >
      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-medium text-white shadow-md transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <span className="relative flex h-2 w-2">
            {pendingCount > 0 ? (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
            ) : null}
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                pendingCount > 0 ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
            />
          </span>
          <Activity
            className="h-3.5 w-3.5 text-slate-300"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>Telemetry</span>
          <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-white tabular-nums">
            {pendingCount > 0
              ? `${pendingCount}/${snapshot.entries.length}`
              : snapshot.entries.length}
          </span>
        </button>
      ) : (
        <div className="w-[calc(100vw-5rem)] max-w-sm overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xl">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3.5 py-2.5 text-white">
            <div className="min-w-0">
              <h2 className="text-xs font-semibold tracking-tight">
                Dev Event Queue
              </h2>
              <p className="text-[11px] text-slate-300 tabular-nums">
                {snapshot.queuedCount} queued · {snapshot.inFlightCount} in flight
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => void flushEventsNow()}
                disabled={snapshot.queuedCount === 0}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-40"
              >
                <Send
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Flush</span>
              </button>
              <button
                type="button"
                onClick={() => clearTrackedHistory()}
                aria-label="Clear tracked event history"
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <Trash2
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Clear</span>
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Collapse event debug panel"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-white transition hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto p-2.5">
            {snapshot.entries.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-500">
                No events recorded in this tab yet. Navigate or mutate a task to
                inspect batches.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {snapshot.entries.map((entry) => (
                  <li
                    key={entry.eventId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {entry.eventId.slice(0, 8)}
                        </span>
                        <span className="truncate font-mono font-semibold text-slate-900">
                          {entry.name}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${STATUS_BADGE_CLASSES[entry.status]}`}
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

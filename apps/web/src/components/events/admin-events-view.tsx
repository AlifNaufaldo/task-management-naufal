'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api-client';
import { formatDateTime } from '@/lib/task-helpers';
import {
  ALLOWED_EVENT_NAMES,
  type EventName,
  type EventRecord,
  type EventStatsResponse,
  type PaginatedResponse,
} from '@/lib/types';
import { useCurrentUser } from '@/providers/auth-provider';

const WINDOW_OPTIONS = [7, 14, 30] as const;

export function AdminEventsView() {
  const { user } = useCurrentUser();
  const [days, setDays] = useState<(typeof WINDOW_OPTIONS)[number]>(14);
  const [nameFilter, setNameFilter] = useState<EventName | ''>('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);

  const isAdmin = user.role === 'ADMIN';

  const statsQueryString = useMemo(() => {
    const qs = new URLSearchParams();
    qs.set('days', String(days));
    if (nameFilter) {
      qs.set('name', nameFilter);
    }
    return qs.toString();
  }, [days, nameFilter]);

  const eventsQueryString = useMemo(() => {
    const qs = new URLSearchParams();
    qs.set('page', String(page));
    qs.set('limit', '20');
    if (nameFilter) {
      qs.set('name', nameFilter);
    }
    if (fromDate) {
      qs.set('from', `${fromDate}T00:00:00.000Z`);
    }
    if (toDate) {
      qs.set('to', `${toDate}T23:59:59.999Z`);
    }
    return qs.toString();
  }, [page, nameFilter, fromDate, toDate]);

  const statsQuery = useQuery({
    queryKey: ['events', 'stats', statsQueryString],
    queryFn: () =>
      apiFetch<EventStatsResponse>(`/events/stats?${statsQueryString}`),
    enabled: isAdmin,
  });

  const eventsQuery = useQuery({
    queryKey: ['events', 'list', eventsQueryString],
    queryFn: () =>
      apiFetch<PaginatedResponse<EventRecord>>(`/events?${eventsQueryString}`),
    enabled: isAdmin,
  });

  if (!isAdmin) {
    return (
      <section
        aria-labelledby="forbidden-heading"
        className="rounded-lg border border-amber-300 bg-amber-50 p-6"
      >
        <h1
          id="forbidden-heading"
          className="text-lg font-semibold tracking-tight text-amber-950"
        >
          403: Administrator access required
        </h1>
        <p className="mt-1.5 text-sm text-amber-900">
          Your account ({user.email}) has standard team member access. Event
          analytics and raw telemetry logs are restricted to workspace
          administrators.
        </p>
        <div className="mt-4">
          <Link
            href="/tasks"
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Return to workspace tasks
          </Link>
        </div>
      </section>
    );
  }

  const stats = statsQuery.data;
  const eventsData = eventsQuery.data;
  const maxDayCount = Math.max(
    1,
    ...(stats?.byDay.map((bucket) => bucket.count) ?? [1]),
  );
  const maxNameCount = Math.max(
    1,
    ...(stats?.byName.map((bucket) => bucket.count) ?? [1]),
  );

  const hasLogFilters = Boolean(nameFilter || fromDate || toDate);

  return (
    <section aria-labelledby="events-dashboard-heading" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1
            id="events-dashboard-heading"
            className="text-2xl font-semibold tracking-tight text-slate-900"
          >
            Event Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Client activity volume, event distribution, and raw ingestion log.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-slate-300 bg-white p-1">
          {WINDOW_OPTIONS.map((windowDays) => {
            const active = days === windowDays;
            return (
              <button
                key={windowDays}
                type="button"
                aria-pressed={active}
                onClick={() => setDays(windowDays)}
                className={`inline-flex min-h-9 items-center rounded px-3 py-1 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {windowDays}d
              </button>
            );
          })}
        </div>
      </div>

      {statsQuery.isLoading ? (
        <div role="status" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-200 bg-white p-4"
            >
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="mt-3 h-7 w-16 rounded bg-slate-200" />
            </div>
          ))}
        </div>
      ) : statsQuery.isError ? (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 p-5"
        >
          <p className="text-sm text-red-800">
            {statsQuery.error instanceof ApiError
              ? statsQuery.error.message
              : 'Failed to load aggregated event statistics.'}
          </p>
          <button
            type="button"
            onClick={() => void statsQuery.refetch()}
            className="mt-3 inline-flex min-h-11 items-center rounded-md border border-red-400 bg-white px-3.5 py-1.5 text-xs font-medium text-red-900 hover:bg-red-100"
          >
            Retry stats
          </button>
        </div>
      ) : stats ? (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-600">Total events</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
                {stats.total.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-600">Unique users</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
                {stats.uniqueUsers.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-600">
                Unique sessions
              </p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
                {stats.uniqueSessions.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-600">Window</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
                Last {days} days
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold tracking-tight text-slate-900">
                  Ingested events per UTC day (last {days} days)
                </h2>
                {nameFilter ? (
                  <span className="text-xs font-medium text-slate-600">
                    Filtered: {nameFilter}
                  </span>
                ) : null}
              </div>

              {stats.byDay.length === 0 ? (
                <p className="mt-6 text-sm text-slate-600">
                  No daily buckets recorded for this window.
                </p>
              ) : (
                <div className="mt-5">
                  <div
                    role="img"
                    aria-label={`Daily event volume bar chart across ${days} days`}
                    className="flex h-44 items-end gap-1.5 border-b border-slate-200 pb-2"
                  >
                    {stats.byDay.map((bucket) => {
                      const heightPct =
                        bucket.count === 0
                          ? 2
                          : Math.max(
                              8,
                              Math.round((bucket.count / maxDayCount) * 100),
                            );
                      return (
                        <div
                          key={bucket.date}
                          title={`${bucket.date}: ${bucket.count} events`}
                          className="group flex h-full flex-1 flex-col items-center justify-end"
                        >
                          <span className="mb-1 hidden text-[10px] font-semibold text-slate-700 group-hover:block">
                            {bucket.count}
                          </span>
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full rounded-t transition ${
                              bucket.count > 0
                                ? 'bg-slate-800 group-hover:bg-slate-950'
                                : 'bg-slate-200'
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                    <span>{stats.byDay[0]?.date}</span>
                    <span>
                      Peak: {maxDayCount} {maxDayCount === 1 ? 'event' : 'events'}
                    </span>
                    <span>{stats.byDay[stats.byDay.length - 1]?.date}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-2">
              <h2 className="text-base font-semibold tracking-tight text-slate-900">
                Volume by event type
              </h2>
              {stats.byName.length === 0 ? (
                <p className="mt-4 text-sm text-slate-600">
                  No events recorded in the selected window.
                </p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {stats.byName.map((row) => {
                    const pct = Math.max(
                      4,
                      Math.round((row.count / maxNameCount) * 100),
                    );
                    return (
                      <li key={row.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-medium text-slate-900">
                            {row.name}
                          </span>
                          <span className="font-semibold text-slate-700">
                            {row.count.toLocaleString()}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded bg-slate-100">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded bg-slate-800"
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </>
      ) : null}

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              Raw event log
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Inspect ingested payloads ordered newest-first. Click any row to
              expand JSON properties.
            </p>
          </div>
          {hasLogFilters ? (
            <button
              type="button"
              onClick={() => {
                setNameFilter('');
                setFromDate('');
                setToDate('');
                setPage(1);
              }}
              className="inline-flex min-h-9 items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Reset log filters
            </button>
          ) : null}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="events-filter-name"
              className="block text-xs font-medium text-slate-700"
            >
              Event name
            </label>
            <select
              id="events-filter-name"
              value={nameFilter}
              onChange={(event) => {
                setNameFilter(event.target.value as EventName | '');
                setPage(1);
              }}
              className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              <option value="">All event names</option>
              {ALLOWED_EVENT_NAMES.map((eventName) => (
                <option key={eventName} value={eventName}>
                  {eventName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="events-filter-from"
              className="block text-xs font-medium text-slate-700"
            >
              From date (UTC)
            </label>
            <input
              id="events-filter-from"
              type="date"
              value={fromDate}
              onChange={(event) => {
                setFromDate(event.target.value);
                setPage(1);
              }}
              className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="events-filter-to"
              className="block text-xs font-medium text-slate-700"
            >
              To date (UTC)
            </label>
            <input
              id="events-filter-to"
              type="date"
              value={toDate}
              onChange={(event) => {
                setToDate(event.target.value);
                setPage(1);
              }}
              className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>
        </div>

        {eventsQuery.isLoading ? (
          <div role="status" className="mt-5 space-y-2">
            <p className="text-xs text-slate-600">Loading event log...</p>
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="h-10 w-full rounded bg-slate-100" />
            ))}
          </div>
        ) : eventsQuery.isError ? (
          <div
            role="alert"
            className="mt-5 rounded-md border border-red-300 bg-red-50 p-4"
          >
            <p className="text-sm text-red-800">
              {eventsQuery.error instanceof ApiError
                ? eventsQuery.error.message
                : 'Failed to load raw event log.'}
            </p>
            <button
              type="button"
              onClick={() => void eventsQuery.refetch()}
              className="mt-2 inline-flex min-h-11 items-center rounded-md border border-red-400 bg-white px-3 py-1.5 text-xs font-medium text-red-900 hover:bg-red-100"
            >
              Retry log
            </button>
          </div>
        ) : eventsData && eventsData.items.length === 0 ? (
          <div className="mt-5 rounded-md border border-slate-200 bg-slate-50 p-6 text-center">
            <p className="text-sm font-medium text-slate-800">
              No events match the selected filters.
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Adjust the event type or date range to inspect stored records.
            </p>
          </div>
        ) : eventsData ? (
          <div className="mt-5 space-y-4">
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-slate-700">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      Event
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      Received
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      User / Session
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      URL
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      Payload
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {eventsData.items.map((item) => {
                    const isExpanded = expandedEventId === item.eventId;
                    return (
                      <tr key={item.eventId} className="align-top">
                        <td className="px-3 py-2.5">
                          <div className="font-mono font-semibold text-slate-900">
                            {item.name}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {item.eventId.slice(0, 12)}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                          {formatDateTime(item.receivedAt)}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-mono text-[11px] text-slate-800">
                            {item.userId
                              ? `user:${item.userId.slice(0, 8)}`
                              : 'anonymous'}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {item.sessionId.slice(0, 14)}
                          </div>
                        </td>
                        <td className="max-w-52 truncate px-3 py-2.5 text-slate-700">
                          {item.url}
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedEventId(
                                isExpanded ? null : item.eventId,
                              )
                            }
                            className="inline-flex min-h-8 items-center rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                          >
                            {isExpanded ? 'Hide JSON' : 'Inspect JSON'}
                          </button>
                          {isExpanded ? (
                            <pre className="mt-2 max-w-xs overflow-x-auto rounded border border-slate-200 bg-slate-950 p-2.5 font-mono text-[11px] text-slate-100">
                              {JSON.stringify(item.properties ?? {}, null, 2)}
                            </pre>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <span>
                Page {eventsData.page} of {eventsData.totalPages} (
                {eventsData.total.toLocaleString()} events)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={eventsData.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:text-slate-400"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={eventsData.page >= eventsData.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(eventsData.totalPages, p + 1))
                  }
                  className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:text-slate-400"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

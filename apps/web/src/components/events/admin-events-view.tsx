'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  ArrowUp,
  Calendar,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Database,
  Layers,
  RotateCcw,
  ShieldAlert,
  Users,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import {
  Fragment,
  useMemo,
  useState,
} from 'react';
import { CustomSelect } from '@/components/ui/custom-select';
import { Pagination } from '@/components/ui/pagination';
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
const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

function getEventBadgeClasses(name: string): {
  pill: string;
  dot: string;
  bar: string;
} {
  if (name.startsWith('auth_')) {
    return {
      pill: 'border-violet-200 bg-violet-50 text-violet-900',
      dot: 'bg-violet-500',
      bar: 'bg-violet-600',
    };
  }
  if (name.startsWith('task_')) {
    return {
      pill: 'border-sky-200 bg-sky-50 text-sky-900',
      dot: 'bg-sky-500',
      bar: 'bg-sky-600',
    };
  }
  if (name.startsWith('comment_')) {
    return {
      pill: 'border-emerald-200 bg-emerald-50 text-emerald-900',
      dot: 'bg-emerald-500',
      bar: 'bg-emerald-600',
    };
  }
  return {
    pill: 'border-slate-200 bg-slate-100 text-slate-800',
    dot: 'bg-slate-500',
    bar: 'bg-slate-700',
  };
}

function EventNameFilter({
  value,
  onChange,
}: {
  value: EventName | '';
  onChange: (nextValue: EventName | '') => void;
}) {
  return (
    <CustomSelect
      id="events-filter-name"
      ariaLabel="Filter by event name"
      listboxLabel="Event name options"
      value={value}
      onChange={(next) => onChange(next as EventName | '')}
      placeholder="All event names"
      highlightWhenSet={true}
      className="w-52"
      menuClassName="w-56 max-h-52"
      options={[
        { value: '', label: 'All event names' },
        ...ALLOWED_EVENT_NAMES.map((eventName) => ({
          value: eventName,
          label: eventName,
          dotClassName: getEventBadgeClasses(eventName).dot,
          mono: true,
        })),
      ]}
    />
  );
}

export function AdminEventsView() {
  const { user } = useCurrentUser();
  const [days, setDays] = useState<(typeof WINDOW_OPTIONS)[number]>(14);
  const [nameFilter, setNameFilter] = useState<EventName | ''>('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState<number>(10);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const [copiedEventId, setCopiedEventId] = useState<string | null>(null);

  const handleCopyJson = async (eventId: string, properties: unknown) => {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(properties ?? {}, null, 2),
      );
      setCopiedEventId(eventId);
      setTimeout(() => {
        setCopiedEventId((prev) => (prev === eventId ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API unavailable in non-secure context
    }
  };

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
    qs.set('limit', String(limit));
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
  }, [page, limit, nameFilter, fromDate, toDate]);

  const statsQuery = useQuery({
    queryKey: ['events', 'stats', statsQueryString],
    queryFn: () =>
      apiFetch<EventStatsResponse>(`/events/stats?${statsQueryString}`),
    placeholderData: keepPreviousData,
    enabled: isAdmin,
  });

  const eventsQuery = useQuery({
    queryKey: ['events', 'list', eventsQueryString],
    queryFn: () =>
      apiFetch<PaginatedResponse<EventRecord>>(`/events?${eventsQueryString}`),
    placeholderData: keepPreviousData,
    enabled: isAdmin,
  });

  if (!isAdmin) {
    return (
      <section
        aria-labelledby="forbidden-heading"
        className="rounded-xl border border-amber-300 bg-amber-50 p-6"
      >
        <div className="flex items-start gap-3">
          <ShieldAlert
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-800"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div>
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
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                Return to workspace tasks
              </Link>
            </div>
          </div>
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
          <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-medium text-slate-700 shadow-2xs">
            <Activity
              className="h-4 w-4 shrink-0 text-emerald-600"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>Telemetry &amp; Audit</span>
          </div>
          <h1
            id="events-dashboard-heading"
            className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl"
          >
            Event Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Client activity volume, event distribution, and raw ingestion log.
          </p>
        </div>

        <div
          role="group"
          aria-label="Analytics time window"
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white p-1 shadow-2xs"
        >
          {WINDOW_OPTIONS.map((windowDays) => {
            const active = days === windowDays;
            return (
              <button
                key={windowDays}
                type="button"
                aria-pressed={active}
                onClick={() => setDays(windowDays)}
                className={`inline-flex min-h-11 min-w-12 items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold tabular-nums transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                  active
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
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
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
              <div className="mt-3 h-8 w-20 animate-pulse rounded bg-slate-200" />
            </div>
          ))}
        </div>
      ) : statsQuery.isError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-5"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-red-900">
            <AlertCircle
              className="h-4 w-4 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>Failed to load statistics</span>
          </div>
          <p className="mt-1 text-sm text-red-800">
            {statsQuery.error instanceof ApiError
              ? statsQuery.error.message
              : 'Failed to load aggregated event statistics.'}
          </p>
          <button
            type="button"
            onClick={() => void statsQuery.refetch()}
            className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-red-400 bg-white px-3.5 py-1.5 text-xs font-medium text-red-900 hover:bg-red-100"
          >
            Retry stats
          </button>
        </div>
      ) : stats ? (
        <div
          className={`space-y-6 transition-opacity ${
            statsQuery.isPlaceholderData ? 'opacity-70' : 'opacity-100'
          }`}
        >
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-600">
                  Total events
                </p>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Zap
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </span>
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums sm:text-3xl">
                {stats.total.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                ~{Math.round(stats.total / days).toLocaleString()} / day avg
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-600">
                  Unique users
                </p>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                  <Users
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </span>
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums sm:text-3xl">
                {stats.uniqueUsers.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Authenticated actors
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-600">
                  Unique sessions
                </p>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <Layers
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </span>
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums sm:text-3xl">
                {stats.uniqueSessions.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Browser sessions tracked
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-600">
                  Active window
                </p>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
                  <Calendar
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </span>
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums sm:text-3xl">
                {days}d
              </p>
              <p className="mt-1 text-xs text-slate-500">
                UTC rolling window
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <div className="flex flex-col rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs lg:col-span-3 lg:h-80">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-slate-900">
                    Ingested events per UTC day
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Last {days} days · Peak {maxDayCount.toLocaleString()}{' '}
                    {maxDayCount === 1 ? 'event' : 'events'}
                  </p>
                </div>
                {nameFilter ? (
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-700">
                    {nameFilter}
                  </span>
                ) : null}
              </div>

              {stats.byDay.length === 0 ? (
                <p className="mt-6 text-sm text-slate-600">
                  No daily buckets recorded for this window.
                </p>
              ) : (
                <div className="mt-5">
                  <div className="relative">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 bottom-2 flex flex-col justify-between"
                    >
                      <div className="border-t border-dashed border-slate-200/80" />
                      <div className="border-t border-dashed border-slate-200/80" />
                      <div className="border-t border-dashed border-slate-200/80" />
                    </div>
                    <div
                      role="img"
                      aria-label={`Daily event volume bar chart across ${days} days`}
                      className="relative flex h-44 items-end gap-1.5 border-b border-slate-200 pb-2"
                    >
                      {stats.byDay.map((bucket) => {
                        const heightPct =
                          bucket.count === 0
                            ? 3
                            : Math.max(
                                10,
                                Math.round((bucket.count / maxDayCount) * 100),
                              );
                        return (
                          <div
                            key={bucket.date}
                            title={`${bucket.date}: ${bucket.count} events`}
                            className="group relative flex h-full flex-1 flex-col items-center justify-end"
                          >
                            <span className="pointer-events-none absolute -top-6 z-10 rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white opacity-0 shadow-xs transition group-hover:opacity-100 tabular-nums">
                              {bucket.count}
                            </span>
                            <div
                              style={{ height: `${heightPct}%` }}
                              className={`w-full max-w-8 rounded-t-md transition-colors ${
                                bucket.count > 0
                                  ? 'bg-slate-800 group-hover:bg-sky-600'
                                  : 'bg-slate-200/70'
                              }`}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between font-mono text-[11px] text-slate-500 tabular-nums">
                    <span>{stats.byDay[0]?.date}</span>
                    <span>{stats.byDay[stats.byDay.length - 1]?.date}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs lg:col-span-2 lg:h-80">
              <div className="flex shrink-0 items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold tracking-tight text-slate-900">
                  Volume by event type
                </h2>
                <span className="text-xs text-slate-500">Click to filter</span>
              </div>
              {stats.byName.length === 0 ? (
                <p className="mt-4 text-sm text-slate-600">
                  No events recorded in the selected window.
                </p>
              ) : (
                <ul className="mt-4 min-h-0 max-h-64 flex-1 space-y-2.5 overflow-y-auto overscroll-contain pr-1 lg:max-h-none">
                  {stats.byName.map((row) => {
                    const pct = Math.max(
                      4,
                      Math.round((row.count / maxNameCount) * 100),
                    );
                    const badge = getEventBadgeClasses(row.name);
                    const isSelected = nameFilter === row.name;
                    return (
                      <li key={row.name}>
                        <button
                          type="button"
                          onClick={() => {
                            setNameFilter(
                              isSelected ? '' : (row.name as EventName),
                            );
                            setPage(1);
                          }}
                          className={`w-full rounded-lg p-1.5 text-left transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                            isSelected ? 'bg-slate-100/80 ring-1 ring-slate-300' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-2 font-mono font-medium text-slate-900">
                              <span
                                className={`h-2 w-2 rounded-full ${badge.dot}`}
                                aria-hidden="true"
                              />
                              {row.name}
                            </span>
                            <span className="font-semibold text-slate-700 tabular-nums">
                              {row.count.toLocaleString()}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              style={{ width: `${pct}%` }}
                              className={`h-full rounded-full ${badge.bar}`}
                            />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}

      <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              Raw event log
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Newest-first telemetry stream. Expand any event to inspect or copy
              its JSON payload.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <EventNameFilter
              value={nameFilter}
              onChange={(nextValue) => {
                setNameFilter(nextValue);
                setPage(1);
              }}
            />

            <input
              id="events-filter-from"
              type="date"
              aria-label="From date (UTC)"
              title="From date (UTC)"
              value={fromDate}
              onChange={(event) => {
                setFromDate(event.target.value);
                setPage(1);
              }}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base text-slate-900 shadow-2xs tabular-nums focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none sm:text-xs"
            />

            <span className="text-xs text-slate-400" aria-hidden="true">
              –
            </span>

            <input
              id="events-filter-to"
              type="date"
              aria-label="To date (UTC)"
              title="To date (UTC)"
              value={toDate}
              onChange={(event) => {
                setToDate(event.target.value);
                setPage(1);
              }}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base text-slate-900 shadow-2xs tabular-nums focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none sm:text-xs"
            />

            {hasLogFilters ? (
              <button
                type="button"
                onClick={() => {
                  setNameFilter('');
                  setFromDate('');
                  setToDate('');
                  setPage(1);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <RotateCcw
                  className="h-4 w-4 shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Reset</span>
              </button>
            ) : null}
          </div>
        </div>

        {eventsQuery.isLoading ? (
          <div role="status" className="mt-5 space-y-2">
            <p className="text-xs text-slate-600">Loading event log...</p>
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-12 w-full animate-pulse rounded-lg bg-slate-100"
              />
            ))}
          </div>
        ) : eventsQuery.isError ? (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-red-300 bg-red-50 p-4"
          >
            <p className="text-sm text-red-800">
              {eventsQuery.error instanceof ApiError
                ? eventsQuery.error.message
                : 'Failed to load raw event log.'}
            </p>
            <button
              type="button"
              onClick={() => void eventsQuery.refetch()}
              className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-red-400 bg-white px-3.5 py-1.5 text-xs font-medium text-red-900 hover:bg-red-100"
            >
              Retry log
            </button>
          </div>
        ) : eventsData && eventsData.items.length === 0 ? (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
            <p className="text-sm font-medium text-slate-800">
              No events match the selected filters.
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Adjust the event type or date range to inspect stored records.
            </p>
          </div>
        ) : eventsData ? (
          <div
            className={`mt-5 space-y-4 transition-opacity ${
              eventsQuery.isPlaceholderData ? 'opacity-70' : 'opacity-100'
            }`}
          >
            <div className="space-y-3 md:hidden">
              {eventsData.items.map((item) => {
                const isExpanded = expandedEventId === item.eventId;
                const isCopied = copiedEventId === item.eventId;
                const badge = getEventBadgeClasses(item.name);
                return (
                  <div
                    key={item.eventId}
                    className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-medium ${badge.pill}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                          aria-hidden="true"
                        />
                        {item.name}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {formatDateTime(item.receivedAt)}
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                      <div className="truncate font-mono text-[11px] text-slate-700">
                        {item.url}
                      </div>
                      <div className="flex items-center justify-between font-mono text-[11px] text-slate-500">
                        <span>
                          {item.userId
                            ? `user:${item.userId.slice(0, 8)}`
                            : 'anonymous'}
                        </span>
                        <span>{item.sessionId.slice(0, 14)}</span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {item.eventId.slice(0, 12)}
                      </span>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedEventId(isExpanded ? null : item.eventId)
                        }
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                      >
                        <Code2
                          className="h-4 w-4 shrink-0"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>{isExpanded ? 'Hide JSON' : 'Payload'}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </button>
                    </div>

                    {isExpanded ? (
                      <div className="mt-2.5 overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
                        <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
                          <span className="font-mono text-[11px] text-slate-400">
                            properties.json
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyJson(item.eventId, item.properties)
                            }
                            className="inline-flex min-h-8 items-center gap-1 rounded px-2 py-1 font-mono text-[11px] text-slate-300 transition hover:bg-slate-800 hover:text-white"
                          >
                            {isCopied ? (
                              <>
                                <Check
                                  className="h-3.5 w-3.5 text-emerald-400"
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy
                                  className="h-3.5 w-3.5"
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="max-h-64 overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                          {JSON.stringify(item.properties ?? {}, null, 2)}
                        </pre>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-hidden rounded-xl border border-slate-200/90 md:block">
              <table className="w-full table-fixed divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50/90 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                  <tr>
                    <th scope="col" className="w-[24%] px-4 py-3">
                      Event
                    </th>
                    <th scope="col" className="w-[18%] px-4 py-3">
                      Received
                    </th>
                    <th scope="col" className="w-[20%] px-4 py-3">
                      Actor / Session
                    </th>
                    <th scope="col" className="w-[22%] px-4 py-3">
                      URL
                    </th>
                    <th scope="col" className="w-[16%] px-4 py-3 text-right">
                      Payload
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 bg-white">
                  {eventsData.items.map((item) => {
                    const isExpanded = expandedEventId === item.eventId;
                    const isCopied = copiedEventId === item.eventId;
                    const badge = getEventBadgeClasses(item.name);
                    return (
                      <Fragment key={item.eventId}>
                        <tr
                          className={`align-middle transition-colors ${
                            isExpanded
                              ? 'bg-slate-50/90'
                              : 'hover:bg-slate-50/70'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-medium ${badge.pill}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                                aria-hidden="true"
                              />
                              {item.name}
                            </span>
                            <div className="mt-1 pl-1 font-mono text-[11px] text-slate-400 tabular-nums">
                              {item.eventId.slice(0, 12)}
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-slate-700 tabular-nums">
                            {formatDateTime(item.receivedAt)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="truncate font-mono text-[11px] font-medium text-slate-800">
                              {item.userId
                                ? `user:${item.userId.slice(0, 8)}`
                                : 'anonymous'}
                            </div>
                            <div className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                              {item.sessionId.slice(0, 14)}
                            </div>
                          </td>
                          <td
                            className="truncate px-4 py-3 font-mono text-[11px] text-slate-600"
                            title={item.url}
                          >
                            {item.url}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() =>
                                setExpandedEventId(
                                  isExpanded ? null : item.eventId,
                                )
                              }
                              className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                                isExpanded
                                  ? 'border-slate-900 bg-slate-900 text-white'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                              }`}
                            >
                              <Code2
                                className="h-4 w-4 shrink-0"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                              <span>{isExpanded ? 'Hide' : 'Inspect'}</span>
                            </button>
                          </td>
                        </tr>

                        {isExpanded ? (
                          <tr className="bg-slate-50/70">
                            <td colSpan={5} className="px-4 pt-1 pb-4">
                              <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-sm">
                                <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
                                  <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
                                    <span className="text-slate-200">
                                      {item.name}
                                    </span>
                                    <span>·</span>
                                    <span>{item.eventId}</span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopyJson(
                                        item.eventId,
                                        item.properties,
                                      )
                                    }
                                    className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[11px] text-slate-300 transition hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                                  >
                                    {isCopied ? (
                                      <>
                                        <Check
                                          className="h-3.5 w-3.5 text-emerald-400"
                                          strokeWidth={1.75}
                                          aria-hidden="true"
                                        />
                                        <span>Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy
                                          className="h-3.5 w-3.5"
                                          strokeWidth={1.75}
                                          aria-hidden="true"
                                        />
                                        <span>Copy JSON</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                                <pre className="max-h-72 overflow-x-auto p-4 font-mono text-xs leading-relaxed text-slate-100">
                                  {JSON.stringify(
                                    item.properties ?? {},
                                    null,
                                    2,
                                  )}
                                </pre>
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <Pagination
              ariaLabel="Events log pagination"
              page={eventsData.page}
              limit={eventsData.limit}
              total={eventsData.total}
              totalPages={eventsData.totalPages}
              itemLabel={eventsData.total === 1 ? 'event' : 'events'}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              onPageChange={(nextPage) => setPage(nextPage)}
              onPageSizeChange={(nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              }}
            />
          </div>
        ) : null}
      </div>

      <footer
        aria-label="Telemetry pipeline summary"
        className="rounded-xl border border-slate-200/90 bg-slate-950 p-5 text-slate-100 shadow-2xs"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] tracking-wider text-emerald-400 uppercase">
              <Database
                className="h-4 w-4 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>MongoDB 8.0 · Batch Telemetry Pipeline</span>
            </div>
            <p className="text-sm font-medium text-white">
              {stats
                ? `${stats.byName.length} of ${ALLOWED_EVENT_NAMES.length} tracked event schemas active in the last ${days} days`
                : 'Idempotent client event ingestion'}
            </p>
            <p className="text-xs text-slate-400">
              Events are batched via{' '}
              <code className="font-mono text-slate-200">
                POST /api/v1/events/batch
              </code>{' '}
              and deduplicated by{' '}
              <code className="font-mono text-slate-200">eventId</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 font-mono text-[11px] text-violet-200">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
              auth_*
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 font-mono text-[11px] text-sky-200">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
              task_*
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              comment_*
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-[11px] text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
              page_view / search
            </span>

            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="ml-1 inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <ArrowUp
                className="h-4 w-4 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Top</span>
            </button>
          </div>
        </div>
      </footer>
    </section>
  );
}

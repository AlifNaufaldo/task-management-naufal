import type { EventName } from '@/lib/types';

export type TrackedEventStatus = 'queued' | 'sent' | 'acknowledged' | 'failed';

export type TrackedEventEntry = {
  eventId: string;
  name: EventName;
  url: string;
  properties: Record<string, unknown>;
  clientTs: string;
  status: TrackedEventStatus;
  attempts: number;
  updatedAt: string;
};

export type EventIngestPayloadItem = {
  eventId: string;
  name: EventName;
  anonymousId: string;
  sessionId: string;
  url: string;
  properties: Record<string, unknown>;
  clientTs: string;
};

export type TrackerSnapshot = {
  entries: TrackedEventEntry[];
  queuedCount: number;
  inFlightCount: number;
};

const ANON_STORAGE_KEY = 'tmp_anon_id';
const SESSION_STORAGE_KEY = 'tmp_session_id';
const BATCH_ENDPOINT = '/api/v1/events/batch';
const FLUSH_THRESHOLD = 10;
const FLUSH_INTERVAL_MS = 2500;
const MAX_BATCH_SIZE = 50;
const MAX_RETRY_ATTEMPTS = 4; // 1 initial attempt + up to 3 backoff retries (1s, 2s, 4s)
const MAX_HISTORY_ENTRIES = 80;

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function getOrCreateStorageId(storage: Storage | null, key: string, prefix: string): string {
  if (!storage) {
    return `${prefix}-${generateUuid()}`;
  }
  try {
    const existing = storage.getItem(key);
    if (existing && existing.trim().length > 0) {
      return existing;
    }
    const created = `${prefix}-${generateUuid()}`;
    storage.setItem(key, created);
    return created;
  } catch {
    return `${prefix}-${generateUuid()}`;
  }
}

export function getAnonymousId(): string {
  if (typeof window === 'undefined') {
    return 'ssr-anon';
  }
  return getOrCreateStorageId(window.localStorage, ANON_STORAGE_KEY, 'anon');
}

export function getSessionId(): string {
  if (typeof window === 'undefined') {
    return 'ssr-session';
  }
  return getOrCreateStorageId(window.sessionStorage, SESSION_STORAGE_KEY, 'sess');
}

function sanitizeProperties(
  raw?: Record<string, unknown>,
): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  try {
    const serialized = JSON.stringify(raw);
    if (serialized.length <= 3800) {
      return raw;
    }
    return { truncated: true };
  } catch {
    return {};
  }
}

type PendingItem = {
  payload: EventIngestPayloadItem;
  attempts: number;
  nextEligibleAt: number;
  inFlight: boolean;
};

class ClientEventTracker {
  private pending = new Map<string, PendingItem>();
  private history: TrackedEventEntry[] = [];
  private listeners = new Set<() => void>();
  private snapshot: TrackerSnapshot = {
    entries: [],
    queuedCount: 0,
    inFlightCount: 0,
  };
  private periodicTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private lifecycleBound = false;

  subscribe = (listener: () => void): (() => void) => {
    this.ensureLifecycleListeners();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): TrackerSnapshot => {
    return this.snapshot;
  };

  getServerSnapshot = (): TrackerSnapshot => {
    return SERVER_SNAPSHOT;
  };

  track(
    name: EventName,
    properties?: Record<string, unknown>,
    options?: { immediate?: boolean; url?: string },
  ): string {
    if (typeof window === 'undefined') {
      return '';
    }

    this.ensureLifecycleListeners();

    const nowIso = new Date().toISOString();
    const eventId = generateUuid();
    const currentUrl = options?.url ?? window.location.href;
    const cleanProps = sanitizeProperties(properties);

    const payload: EventIngestPayloadItem = {
      eventId,
      name,
      anonymousId: getAnonymousId(),
      sessionId: getSessionId(),
      url: currentUrl,
      properties: cleanProps,
      clientTs: nowIso,
    };

    this.pending.set(eventId, {
      payload,
      attempts: 0,
      nextEligibleAt: 0,
      inFlight: false,
    });

    const nextEntry: TrackedEventEntry = {
      eventId,
      name,
      url: currentUrl,
      properties: cleanProps,
      clientTs: nowIso,
      status: 'queued',
      attempts: 0,
      updatedAt: nowIso,
    };

    this.history = [nextEntry, ...this.history].slice(0, MAX_HISTORY_ENTRIES);

    this.rebuildSnapshotAndEmit();

    if (options?.immediate || this.countReadyPending() >= FLUSH_THRESHOLD) {
      void this.flushNow();
    } else {
      this.schedulePeriodicFlush();
    }

    return eventId;
  }

  async flushNow(): Promise<void> {
    if (typeof window === 'undefined') {
      return;
    }

    this.clearPeriodicTimer();

    const now = Date.now();
    const batch: PendingItem[] = [];

    for (const item of this.pending.values()) {
      if (!item.inFlight && item.nextEligibleAt <= now) {
        batch.push(item);
        if (batch.length >= MAX_BATCH_SIZE) {
          break;
        }
      }
    }

    if (batch.length === 0) {
      return;
    }

    const sentAtIso = new Date().toISOString();
    for (const item of batch) {
      item.inFlight = true;
      item.attempts += 1;
      this.updateHistoryEntry(item.payload.eventId, {
        status: 'sent',
        attempts: item.attempts,
        updatedAt: sentAtIso,
      });
    }
    this.rebuildSnapshotAndEmit();

    const bodyJson = JSON.stringify({
      events: batch.map((item) => item.payload),
    });

    try {
      const response = await fetch(BATCH_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: bodyJson,
        credentials: 'include',
      });

      if (response.ok) {
        const ackAtIso = new Date().toISOString();
        for (const item of batch) {
          this.pending.delete(item.payload.eventId);
          this.updateHistoryEntry(item.payload.eventId, {
            status: 'acknowledged',
            attempts: item.attempts,
            updatedAt: ackAtIso,
          });
        }
        this.rebuildSnapshotAndEmit();

        if (this.countReadyPending() > 0) {
          this.schedulePeriodicFlush();
        }
        return;
      }

      if (response.status >= 500 || response.status === 429) {
        this.handleRetryableFailure(batch);
        return;
      }

      // Permanent 4xx validation error: drop so bad payload never blocks queue
      const failedAtIso = new Date().toISOString();
      for (const item of batch) {
        this.pending.delete(item.payload.eventId);
        this.updateHistoryEntry(item.payload.eventId, {
          status: 'failed',
          attempts: item.attempts,
          updatedAt: failedAtIso,
        });
      }
      this.rebuildSnapshotAndEmit();
    } catch {
      this.handleRetryableFailure(batch);
    }
  }

  flushOnPageUnload(): void {
    if (typeof window === 'undefined') {
      return;
    }

    const batch: PendingItem[] = [];
    for (const item of this.pending.values()) {
      if (!item.inFlight) {
        batch.push(item);
        if (batch.length >= MAX_BATCH_SIZE) {
          break;
        }
      }
    }

    if (batch.length === 0) {
      return;
    }

    const bodyJson = JSON.stringify({
      events: batch.map((item) => item.payload),
    });

    let handedOff = false;

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.sendBeacon === 'function'
    ) {
      const blob = new Blob([bodyJson], { type: 'application/json' });
      handedOff = navigator.sendBeacon(BATCH_ENDPOINT, blob);
    }

    if (!handedOff && typeof fetch === 'function') {
      void fetch(BATCH_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: bodyJson,
        keepalive: true,
        credentials: 'include',
      }).catch(() => undefined);
      handedOff = true;
    }

    if (handedOff) {
      const sentIso = new Date().toISOString();
      for (const item of batch) {
        this.pending.delete(item.payload.eventId);
        this.updateHistoryEntry(item.payload.eventId, {
          status: 'sent',
          attempts: item.attempts + 1,
          updatedAt: sentIso,
        });
      }
      this.rebuildSnapshotAndEmit();
    }
  }

  clearDebugHistory(): void {
    const activeIds = new Set(this.pending.keys());
    this.history = this.history.filter((entry) => activeIds.has(entry.eventId));
    this.rebuildSnapshotAndEmit();
  }

  resetForTests(): void {
    this.clearPeriodicTimer();
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.pending.clear();
    this.history = [];
    this.rebuildSnapshotAndEmit();
  }

  private handleRetryableFailure(batch: PendingItem[]): void {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    let earliestRetryDelay: number | null = null;

    for (const item of batch) {
      item.inFlight = false;
      if (item.attempts >= MAX_RETRY_ATTEMPTS) {
        this.pending.delete(item.payload.eventId);
        this.updateHistoryEntry(item.payload.eventId, {
          status: 'failed',
          attempts: item.attempts,
          updatedAt: nowIso,
        });
      } else {
        // Exponential backoff: 1s, 2s, 4s
        const backoffMs = 1000 * 2 ** (item.attempts - 1);
        item.nextEligibleAt = now + backoffMs;
        if (earliestRetryDelay === null || backoffMs < earliestRetryDelay) {
          earliestRetryDelay = backoffMs;
        }
        this.updateHistoryEntry(item.payload.eventId, {
          status: 'queued',
          attempts: item.attempts,
          updatedAt: nowIso,
        });
      }
    }

    this.rebuildSnapshotAndEmit();

    if (earliestRetryDelay !== null) {
      this.scheduleRetryFlush(earliestRetryDelay);
    }
  }

  private countReadyPending(): number {
    const now = Date.now();
    let count = 0;
    for (const item of this.pending.values()) {
      if (!item.inFlight && item.nextEligibleAt <= now) {
        count += 1;
      }
    }
    return count;
  }

  private schedulePeriodicFlush(): void {
    if (this.periodicTimer !== null) {
      return;
    }
    this.periodicTimer = setTimeout(() => {
      this.periodicTimer = null;
      void this.flushNow();
    }, FLUSH_INTERVAL_MS);
  }

  private clearPeriodicTimer(): void {
    if (this.periodicTimer !== null) {
      clearTimeout(this.periodicTimer);
      this.periodicTimer = null;
    }
  }

  private scheduleRetryFlush(delayMs: number): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
    }
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.flushNow();
    }, delayMs);
  }

  private updateHistoryEntry(
    eventId: string,
    patch: Partial<Pick<TrackedEventEntry, 'status' | 'attempts' | 'updatedAt'>>,
  ): void {
    this.history = this.history.map((entry) =>
      entry.eventId === eventId ? { ...entry, ...patch } : entry,
    );
  }

  private rebuildSnapshotAndEmit(): void {
    let queuedCount = 0;
    let inFlightCount = 0;
    for (const item of this.pending.values()) {
      if (item.inFlight) {
        inFlightCount += 1;
      } else {
        queuedCount += 1;
      }
    }

    this.snapshot = {
      entries: this.history,
      queuedCount,
      inFlightCount,
    };

    for (const listener of this.listeners) {
      listener();
    }
  }

  private ensureLifecycleListeners(): void {
    if (this.lifecycleBound || typeof window === 'undefined') {
      return;
    }
    this.lifecycleBound = true;

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.flushOnPageUnload();
      }
    });

    window.addEventListener('pagehide', () => {
      this.flushOnPageUnload();
    });
  }
}

const SERVER_SNAPSHOT: TrackerSnapshot = {
  entries: [],
  queuedCount: 0,
  inFlightCount: 0,
};

export const eventTracker = new ClientEventTracker();

export function track(
  name: EventName,
  properties?: Record<string, unknown>,
  options?: { immediate?: boolean; url?: string },
): string {
  return eventTracker.track(name, properties, options);
}

export function flushEventsNow(): Promise<void> {
  return eventTracker.flushNow();
}

export function clearTrackedHistory(): void {
  eventTracker.clearDebugHistory();
}

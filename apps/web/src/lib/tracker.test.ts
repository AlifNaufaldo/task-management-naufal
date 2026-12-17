import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eventTracker, flushEventsNow, track } from './tracker';

describe('ClientEventTracker batching, backoff retry, and sendBeacon JSON Blob flush', () => {
  const originalFetch = globalThis.fetch;
  const originalSendBeacon = navigator.sendBeacon;

  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    window.sessionStorage.clear();
    eventTracker.resetForTests();
  });

  afterEach(() => {
    eventTracker.resetForTests();
    globalThis.fetch = originalFetch;
    Object.defineProperty(navigator, 'sendBeacon', {
      value: originalSendBeacon,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      configurable: true,
    });
    vi.useRealTimers();
  });

  it('queues events without userId and transitions them to acknowledged when batch flush succeeds', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ accepted: 2, duplicates: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock;

    const firstId = track('page_view', { path: '/tasks' });
    const secondId = track('filter_applied', { filter: 'status', value: 'TODO' });

    const beforeFlush = eventTracker.getSnapshot();
    expect(beforeFlush.queuedCount).toBe(2);
    expect(beforeFlush.entries.map((entry) => entry.status)).toEqual([
      'queued',
      'queued',
    ]);

    await flushEventsNow();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [endpoint, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(endpoint).toBe('/api/v1/events/batch');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');

    const sentPayload = JSON.parse(init.body as string) as {
      events: Array<Record<string, unknown>>;
    };
    expect(sentPayload.events).toHaveLength(2);
    expect(sentPayload.events.map((item) => item.eventId)).toEqual([
      firstId,
      secondId,
    ]);
    for (const item of sentPayload.events) {
      expect(item).not.toHaveProperty('userId');
      expect(String(item.anonymousId)).toMatch(/^anon-/);
      expect(String(item.sessionId)).toMatch(/^sess-/);
    }

    const afterFlush = eventTracker.getSnapshot();
    expect(afterFlush.queuedCount).toBe(0);
    expect(afterFlush.inFlightCount).toBe(0);
    expect(afterFlush.entries.map((entry) => entry.status)).toEqual([
      'acknowledged',
      'acknowledged',
    ]);
  });

  it('retries failed batches on 503 and network errors with exponential backoff while preserving identical eventIds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('Service Unavailable', { status: 503 }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ accepted: 1, duplicates: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    globalThis.fetch = fetchMock;

    const trackedId = track('task_created', { priority: 'HIGH' });

    await flushEventsNow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(eventTracker.getSnapshot().entries[0]).toMatchObject({
      eventId: trackedId,
      status: 'queued',
      attempts: 1,
    });

    await vi.advanceTimersByTimeAsync(950);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(60);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(eventTracker.getSnapshot().entries[0]).toMatchObject({
      eventId: trackedId,
      status: 'queued',
      attempts: 2,
    });

    await vi.advanceTimersByTimeAsync(1950);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(60);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(eventTracker.getSnapshot().entries[0]).toMatchObject({
      eventId: trackedId,
      status: 'acknowledged',
      attempts: 3,
    });

    const sentEventIds = fetchMock.mock.calls.map((call) => {
      const parsed = JSON.parse((call[1] as RequestInit).body as string) as {
        events: Array<{ eventId: string }>;
      };
      return parsed.events[0]?.eventId;
    });
    expect(sentEventIds).toEqual([trackedId, trackedId, trackedId]);
  });

  it('flushes queued events via navigator.sendBeacon using an application/json Blob on pagehide and visibilitychange', async () => {
    const sendBeaconMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, 'sendBeacon', {
      value: sendBeaconMock,
      configurable: true,
      writable: true,
    });

    const pagehideId = track('comment_added', { length: 24 });
    window.dispatchEvent(new Event('pagehide'));

    expect(sendBeaconMock).toHaveBeenCalledTimes(1);
    const [beaconUrl, beaconBlob] = sendBeaconMock.mock.calls[0] as [
      string,
      Blob,
    ];
    expect(beaconUrl).toBe('/api/v1/events/batch');
    expect(beaconBlob).toBeInstanceOf(Blob);
    expect(beaconBlob.type).toBe('application/json');

    const parsedFirst = JSON.parse(await beaconBlob.text()) as {
      events: Array<Record<string, unknown>>;
    };
    expect(parsedFirst.events).toHaveLength(1);
    expect(parsedFirst.events[0]?.eventId).toBe(pagehideId);
    expect(parsedFirst.events[0]).not.toHaveProperty('userId');

    const hiddenId = track('logout', { reason: 'tab_hidden' });
    Object.defineProperty(document, 'visibilityState', {
      value: 'hidden',
      configurable: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));

    expect(sendBeaconMock).toHaveBeenCalledTimes(2);
    const [, secondBlob] = sendBeaconMock.mock.calls[1] as [string, Blob];
    expect(secondBlob).toBeInstanceOf(Blob);
    expect(secondBlob.type).toBe('application/json');

    const parsedSecond = JSON.parse(await secondBlob.text()) as {
      events: Array<Record<string, unknown>>;
    };
    expect(parsedSecond.events[0]?.eventId).toBe(hiddenId);
  });
});

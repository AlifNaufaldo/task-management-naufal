import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Role } from '../src/generated/prisma/enums.js';
import {
  createAuthenticatedActor,
  createTestApp,
  type SeededActor,
  type TestAppHarness,
} from './helpers/test-app.js';

function makeEventPayload(
  index: number,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    eventId: `evt-e2e-${String(index).padStart(3, '0')}`,
    name: 'page_view',
    anonymousId: 'anon-e2e-suite',
    sessionId: 'sess-e2e-suite',
    url: 'http://localhost:3000/tasks',
    properties: { seq: index },
    clientTs: new Date().toISOString(),
    ...overrides,
  };
}

describe('Events batch ingestion validation, cookie userId stamping, idempotency, and admin analytics (e2e)', () => {
  let harness: TestAppHarness;
  let admin: SeededActor;
  let alice: SeededActor;

  beforeAll(async () => {
    harness = await createTestApp();
  });

  beforeEach(async () => {
    await harness.resetState();
    admin = await createAuthenticatedActor(harness, {
      email: 'admin@example.com',
      name: 'Admin Operator',
      role: Role.ADMIN,
    });
    alice = await createAuthenticatedActor(harness, {
      email: 'alice@example.com',
      name: 'Alice Nguyen',
      role: Role.USER,
    });
  });

  afterAll(async () => {
    await harness.close();
  });

  it('accepts anonymous and authenticated batches while rejecting client-supplied userId with 400', async () => {
    await request(harness.httpServer)
      .post('/api/v1/events/batch')
      .send({
        events: [
          makeEventPayload(1, {
            userId: alice.id,
          }),
        ],
      })
      .expect(400);

    const anonRes = await request(harness.httpServer)
      .post('/api/v1/events/batch')
      .send({
        events: [makeEventPayload(2, { name: 'page_view' })],
      })
      .expect(200);

    expect(anonRes.body).toEqual({ accepted: 1, duplicates: 0 });

    const authRes = await request(harness.httpServer)
      .post('/api/v1/events/batch')
      .set('Cookie', alice.cookieHeader)
      .send({
        events: [makeEventPayload(3, { name: 'task_created' })],
      })
      .expect(200);

    expect(authRes.body).toEqual({ accepted: 1, duplicates: 0 });

    const stored = await request(harness.httpServer)
      .get('/api/v1/events?limit=10')
      .set('Cookie', admin.cookieHeader)
      .expect(200);

    expect(stored.body.total).toBe(2);
    const items = stored.body.items as Array<{
      eventId: string;
      userId: string | null;
    }>;
    const anonDoc = items.find((item) => item.eventId === 'evt-e2e-002');
    const authDoc = items.find((item) => item.eventId === 'evt-e2e-003');
    expect(anonDoc?.userId).toBeNull();
    expect(authDoc?.userId).toBe(alice.id);
  });

  it('rejects unknown event names, empty batches, batches exceeding 50 items, and >4096-byte properties with 400', async () => {
    await request(harness.httpServer)
      .post('/api/v1/events/batch')
      .send({
        events: [makeEventPayload(10, { name: 'unknown_custom_event' })],
      })
      .expect(400);

    await request(harness.httpServer)
      .post('/api/v1/events/batch')
      .send({ events: [] })
      .expect(400);

    const fiftyOneEvents = Array.from({ length: 51 }, (_, idx) =>
      makeEventPayload(100 + idx),
    );
    await request(harness.httpServer)
      .post('/api/v1/events/batch')
      .send({ events: fiftyOneEvents })
      .expect(400);

    await request(harness.httpServer)
      .post('/api/v1/events/batch')
      .send({
        events: [
          makeEventPayload(200, {
            properties: { blob: 'x'.repeat(4200) },
          }),
        ],
      })
      .expect(400);
  });

  it('deduplicates replayed overlapping event batches idempotently and exposes exact totals to ADMIN only', async () => {
    const initialFive = [
      makeEventPayload(1, { name: 'page_view' }),
      makeEventPayload(2, { name: 'task_created' }),
      makeEventPayload(3, { name: 'filter_applied' }),
      makeEventPayload(4, { name: 'search_performed' }),
      makeEventPayload(5, { name: 'comment_added' }),
    ];

    const firstRes = await request(harness.httpServer)
      .post('/api/v1/events/batch')
      .set('Cookie', alice.cookieHeader)
      .send({ events: initialFive })
      .expect(200);

    expect(firstRes.body).toEqual({ accepted: 5, duplicates: 0 });

    const overlappingSeven = [
      ...initialFive,
      makeEventPayload(6, { name: 'task_updated' }),
      makeEventPayload(7, { name: 'task_status_changed' }),
    ];

    const replayRes = await request(harness.httpServer)
      .post('/api/v1/events/batch')
      .set('Cookie', alice.cookieHeader)
      .send({ events: overlappingSeven })
      .expect(200);

    expect(replayRes.body).toEqual({ accepted: 2, duplicates: 5 });

    await request(harness.httpServer)
      .get('/api/v1/events')
      .set('Cookie', alice.cookieHeader)
      .expect(403);

    await request(harness.httpServer)
      .get('/api/v1/events/stats')
      .set('Cookie', alice.cookieHeader)
      .expect(403);

    const listRes = await request(harness.httpServer)
      .get('/api/v1/events?limit=50')
      .set('Cookie', admin.cookieHeader)
      .expect(200);

    expect(listRes.body.total).toBe(7);
    expect(listRes.body.items).toHaveLength(7);

    const statsRes = await request(harness.httpServer)
      .get('/api/v1/events/stats?days=14')
      .set('Cookie', admin.cookieHeader)
      .expect(200);

    expect(statsRes.body.total).toBe(7);
    expect(statsRes.body.uniqueUsers).toBe(1);
    expect(statsRes.body.uniqueSessions).toBe(1);
    const sumByName = (
      statsRes.body.byName as Array<{ name: string; count: number }>
    ).reduce((acc, item) => acc + item.count, 0);
    expect(sumByName).toBe(7);
  });
});

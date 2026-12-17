import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Role } from '../src/generated/prisma/enums.js';
import {
  createAuthenticatedActor,
  createTestApp,
  type SeededActor,
  type TestAppHarness,
} from './helpers/test-app.js';

describe('Task comments visibility, chronological pagination, and author/admin mutation permissions (e2e)', () => {
  let harness: TestAppHarness;
  let admin: SeededActor;
  let alice: SeededActor;
  let bob: SeededActor;
  let charlie: SeededActor;
  let sharedTaskId: string;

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
    bob = await createAuthenticatedActor(harness, {
      email: 'bob@example.com',
      name: 'Bob Martinez',
      role: Role.USER,
    });
    charlie = await createAuthenticatedActor(harness, {
      email: 'charlie@example.com',
      name: 'Charlie Chen',
      role: Role.USER,
    });

    const taskRes = await request(harness.httpServer)
      .post('/api/v1/tasks')
      .set('Cookie', alice.cookieHeader)
      .send({
        title: 'Task shared between Alice and Bob',
        assigneeId: bob.id,
      })
      .expect(201);

    sharedTaskId = taskRes.body.id as string;
  });

  afterAll(async () => {
    await harness.close();
  });

  it('allows visible-task users to post and list chronological paginated comments while blocking invisible-task users with 403', async () => {
    await request(harness.httpServer)
      .get(`/api/v1/tasks/${sharedTaskId}/comments`)
      .set('Cookie', charlie.cookieHeader)
      .expect(403);

    await request(harness.httpServer)
      .post(`/api/v1/tasks/${sharedTaskId}/comments`)
      .set('Cookie', charlie.cookieHeader)
      .send({ body: 'Should not be allowed' })
      .expect(403);

    const first = await request(harness.httpServer)
      .post(`/api/v1/tasks/${sharedTaskId}/comments`)
      .set('Cookie', alice.cookieHeader)
      .send({ body: 'First comment from creator Alice' })
      .expect(201);

    const second = await request(harness.httpServer)
      .post(`/api/v1/tasks/${sharedTaskId}/comments`)
      .set('Cookie', bob.cookieHeader)
      .send({ body: 'Second comment from assignee Bob' })
      .expect(201);

    const third = await request(harness.httpServer)
      .post(`/api/v1/tasks/${sharedTaskId}/comments`)
      .set('Cookie', admin.cookieHeader)
      .send({ body: 'Third comment from Admin' })
      .expect(201);

    const page1 = await request(harness.httpServer)
      .get(`/api/v1/tasks/${sharedTaskId}/comments?page=1&limit=2`)
      .set('Cookie', bob.cookieHeader)
      .expect(200);

    expect(page1.body.page).toBe(1);
    expect(page1.body.limit).toBe(2);
    expect(page1.body.total).toBe(3);
    expect(page1.body.totalPages).toBe(2);
    expect(
      (page1.body.items as Array<{ id: string }>).map((item) => item.id),
    ).toEqual([first.body.id, second.body.id]);
    expect(page1.body.items[0].author).toEqual({
      id: alice.id,
      name: 'Alice Nguyen',
    });

    const page2 = await request(harness.httpServer)
      .get(`/api/v1/tasks/${sharedTaskId}/comments?page=2&limit=2`)
      .set('Cookie', bob.cookieHeader)
      .expect(200);

    expect(
      (page2.body.items as Array<{ id: string }>).map((item) => item.id),
    ).toEqual([third.body.id]);
  });

  it('permits comment author and ADMIN to edit or delete while blocking non-author USER including the task creator', async () => {
    const bobCommentRes = await request(harness.httpServer)
      .post(`/api/v1/tasks/${sharedTaskId}/comments`)
      .set('Cookie', bob.cookieHeader)
      .send({ body: 'Bob initial comment' })
      .expect(201);

    const bobCommentId = bobCommentRes.body.id as string;

    await request(harness.httpServer)
      .patch(`/api/v1/comments/${bobCommentId}`)
      .set('Cookie', alice.cookieHeader)
      .send({ body: 'Task creator attempting to overwrite Bob comment' })
      .expect(403);

    await request(harness.httpServer)
      .delete(`/api/v1/comments/${bobCommentId}`)
      .set('Cookie', alice.cookieHeader)
      .expect(403);

    await request(harness.httpServer)
      .patch(`/api/v1/comments/${bobCommentId}`)
      .set('Cookie', charlie.cookieHeader)
      .send({ body: 'Outsider attempting edit' })
      .expect(403);

    const bobUpdated = await request(harness.httpServer)
      .patch(`/api/v1/comments/${bobCommentId}`)
      .set('Cookie', bob.cookieHeader)
      .send({ body: 'Bob updated his own comment' })
      .expect(200);

    expect(bobUpdated.body.body).toBe('Bob updated his own comment');

    const adminEdited = await request(harness.httpServer)
      .patch(`/api/v1/comments/${bobCommentId}`)
      .set('Cookie', admin.cookieHeader)
      .send({ body: 'Admin moderated Bob comment' })
      .expect(200);

    expect(adminEdited.body.body).toBe('Admin moderated Bob comment');

    const aliceCommentRes = await request(harness.httpServer)
      .post(`/api/v1/tasks/${sharedTaskId}/comments`)
      .set('Cookie', alice.cookieHeader)
      .send({ body: 'Alice removable comment' })
      .expect(201);

    await request(harness.httpServer)
      .delete(`/api/v1/comments/${aliceCommentRes.body.id}`)
      .set('Cookie', alice.cookieHeader)
      .expect(200);

    await request(harness.httpServer)
      .delete(`/api/v1/comments/${bobCommentId}`)
      .set('Cookie', admin.cookieHeader)
      .expect(200);

    const remaining = await request(harness.httpServer)
      .get(`/api/v1/tasks/${sharedTaskId}/comments`)
      .set('Cookie', alice.cookieHeader)
      .expect(200);

    expect(remaining.body.total).toBe(0);
  });
});

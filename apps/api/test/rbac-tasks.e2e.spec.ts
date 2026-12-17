import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Role } from '../src/generated/prisma/enums.js';
import {
  createAuthenticatedActor,
  createTestApp,
  type SeededActor,
  type TestAppHarness,
} from './helpers/test-app.js';

describe('Users RBAC, Task visibility, field-level assignee permissions, and query engine (e2e)', () => {
  let harness: TestAppHarness;
  let admin: SeededActor;
  let alice: SeededActor;
  let bob: SeededActor;
  let charlie: SeededActor;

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
  });

  afterAll(async () => {
    await harness.close();
  });

  it('restricts GET /users to ADMIN while serving sanitized /users/options to standard USER accounts', async () => {
    await request(harness.httpServer)
      .get('/api/v1/users')
      .set('Cookie', alice.cookieHeader)
      .expect(403);

    const adminUsersRes = await request(harness.httpServer)
      .get('/api/v1/users')
      .set('Cookie', admin.cookieHeader)
      .expect(200);

    expect(adminUsersRes.body.items).toHaveLength(4);
    expect(adminUsersRes.body.items[0]).toEqual({
      id: expect.any(String),
      email: expect.any(String),
      name: expect.any(String),
      role: expect.stringMatching(/^(ADMIN|USER)$/),
      createdAt: expect.any(String),
    });

    const optionsRes = await request(harness.httpServer)
      .get('/api/v1/users/options')
      .set('Cookie', alice.cookieHeader)
      .expect(200);

    expect(optionsRes.body.items).toHaveLength(4);
    for (const option of optionsRes.body.items as Array<Record<string, unknown>>) {
      expect(Object.keys(option).sort()).toEqual(['id', 'name']);
      expect(option).not.toHaveProperty('email');
      expect(option).not.toHaveProperty('role');
    }
  });

  it('enforces task visibility scope so USER sees only created or assigned tasks while ADMIN sees all', async () => {
    const alicePrivateRes = await request(harness.httpServer)
      .post('/api/v1/tasks')
      .set('Cookie', alice.cookieHeader)
      .send({ title: 'Alice private work' })
      .expect(201);

    const aliceToBobRes = await request(harness.httpServer)
      .post('/api/v1/tasks')
      .set('Cookie', alice.cookieHeader)
      .send({
        title: 'Shared task from Alice to Bob',
        assigneeId: bob.id,
      })
      .expect(201);

    const bobPrivateRes = await request(harness.httpServer)
      .post('/api/v1/tasks')
      .set('Cookie', bob.cookieHeader)
      .send({ title: 'Bob private work' })
      .expect(201);

    const aliceList = await request(harness.httpServer)
      .get('/api/v1/tasks')
      .set('Cookie', alice.cookieHeader)
      .expect(200);

    expect(aliceList.body.total).toBe(2);
    expect(
      (aliceList.body.items as Array<{ id: string }>).map((t) => t.id).sort(),
    ).toEqual([alicePrivateRes.body.id, aliceToBobRes.body.id].sort());

    const bobList = await request(harness.httpServer)
      .get('/api/v1/tasks')
      .set('Cookie', bob.cookieHeader)
      .expect(200);

    expect(bobList.body.total).toBe(2);
    expect(
      (bobList.body.items as Array<{ id: string }>).map((t) => t.id).sort(),
    ).toEqual([aliceToBobRes.body.id, bobPrivateRes.body.id].sort());

    await request(harness.httpServer)
      .get(`/api/v1/tasks/${bobPrivateRes.body.id}`)
      .set('Cookie', alice.cookieHeader)
      .expect(403);

    await request(harness.httpServer)
      .get(`/api/v1/tasks/${aliceToBobRes.body.id}`)
      .set('Cookie', bob.cookieHeader)
      .expect(200);

    await request(harness.httpServer)
      .get(`/api/v1/tasks/${aliceToBobRes.body.id}`)
      .set('Cookie', charlie.cookieHeader)
      .expect(403);

    const adminList = await request(harness.httpServer)
      .get('/api/v1/tasks')
      .set('Cookie', admin.cookieHeader)
      .expect(200);

    expect(adminList.body.total).toBe(3);
  });

  it('enforces field-level PATCH and DELETE permissions for creator, non-creator assignee, unrelated USER, and ADMIN', async () => {
    const createdRes = await request(harness.httpServer)
      .post('/api/v1/tasks')
      .set('Cookie', alice.cookieHeader)
      .send({
        title: 'Initial release checklist',
        description: 'Prepare migration notes',
        priority: 'MEDIUM',
        status: 'TODO',
        assigneeId: bob.id,
      })
      .expect(201);

    const taskId = createdRes.body.id as string;

    const bobStatusPatch = await request(harness.httpServer)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Cookie', bob.cookieHeader)
      .send({ status: 'IN_PROGRESS' })
      .expect(200);

    expect(bobStatusPatch.body.status).toBe('IN_PROGRESS');

    await request(harness.httpServer)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Cookie', bob.cookieHeader)
      .send({ title: 'Illegal' })
      .expect(403);

    await request(harness.httpServer)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Cookie', bob.cookieHeader)
      .send({ priority: 'HIGH' })
      .expect(403);

    await request(harness.httpServer)
      .delete(`/api/v1/tasks/${taskId}`)
      .set('Cookie', bob.cookieHeader)
      .expect(403);

    await request(harness.httpServer)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Cookie', charlie.cookieHeader)
      .send({ status: 'DONE' })
      .expect(403);

    const creatorEdit = await request(harness.httpServer)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Cookie', alice.cookieHeader)
      .send({
        title: 'Creator updated checklist',
        priority: 'HIGH',
        dueDate: '2027-01-15T17:00:00.000Z',
      })
      .expect(200);

    expect(creatorEdit.body.title).toBe('Creator updated checklist');
    expect(creatorEdit.body.priority).toBe('HIGH');

    const adminEdit = await request(harness.httpServer)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Cookie', admin.cookieHeader)
      .send({
        title: 'Admin finalized checklist',
        status: 'DONE',
      })
      .expect(200);

    expect(adminEdit.body.title).toBe('Admin finalized checklist');
    expect(adminEdit.body.status).toBe('DONE');

    await request(harness.httpServer)
      .delete(`/api/v1/tasks/${taskId}`)
      .set('Cookie', alice.cookieHeader)
      .expect(200);

    const secondTask = await request(harness.httpServer)
      .post('/api/v1/tasks')
      .set('Cookie', bob.cookieHeader)
      .send({ title: 'Bob task removable by admin' })
      .expect(201);

    await request(harness.httpServer)
      .delete(`/api/v1/tasks/${secondTask.body.id}`)
      .set('Cookie', admin.cookieHeader)
      .expect(200);
  });

  it('supports pagination, status/priority/assignee filters, allowlisted sorting, and RBAC-scoped pg_trgm search', async () => {
    await request(harness.httpServer)
      .post('/api/v1/tasks')
      .set('Cookie', alice.cookieHeader)
      .send({
        title: 'Alpha Implement authentication cookies',
        description: 'Session security setup',
        status: 'TODO',
        priority: 'HIGH',
        assigneeId: bob.id,
      })
      .expect(201);

    await request(harness.httpServer)
      .post('/api/v1/tasks')
      .set('Cookie', alice.cookieHeader)
      .send({
        title: 'Beta Backlog grooming',
        description: 'Triage unassigned engineering items',
        status: 'IN_PROGRESS',
        priority: 'LOW',
      })
      .expect(201);

    await request(harness.httpServer)
      .post('/api/v1/tasks')
      .set('Cookie', alice.cookieHeader)
      .send({
        title: 'Charlie Export CSV report',
        description: 'Admin reporting export',
        status: 'DONE',
        priority: 'MEDIUM',
        assigneeId: alice.id,
      })
      .expect(201);

    await request(harness.httpServer)
      .post('/api/v1/tasks')
      .set('Cookie', charlie.cookieHeader)
      .send({
        title: 'Delta Secret authentication audit',
        description: 'Private to Charlie only',
        status: 'TODO',
        priority: 'HIGH',
      })
      .expect(201);

    await request(harness.httpServer)
      .get('/api/v1/tasks?limit=101')
      .set('Cookie', alice.cookieHeader)
      .expect(400);

    await request(harness.httpServer)
      .get('/api/v1/tasks?sort=passwordHash:asc')
      .set('Cookie', alice.cookieHeader)
      .expect(400);

    const page1 = await request(harness.httpServer)
      .get('/api/v1/tasks?page=1&limit=2&sort=title:asc')
      .set('Cookie', alice.cookieHeader)
      .expect(200);

    expect(page1.body.page).toBe(1);
    expect(page1.body.limit).toBe(2);
    expect(page1.body.total).toBe(3);
    expect(page1.body.totalPages).toBe(2);
    expect(
      (page1.body.items as Array<{ title: string }>).map((item) => item.title),
    ).toEqual([
      'Alpha Implement authentication cookies',
      'Beta Backlog grooming',
    ]);

    const prioritySorted = await request(harness.httpServer)
      .get('/api/v1/tasks?sort=priority:desc')
      .set('Cookie', alice.cookieHeader)
      .expect(200);

    expect(
      (prioritySorted.body.items as Array<{ priority: string }>).map(
        (item) => item.priority,
      ),
    ).toEqual(['HIGH', 'MEDIUM', 'LOW']);

    const unassignedOnly = await request(harness.httpServer)
      .get('/api/v1/tasks?assigneeId=unassigned')
      .set('Cookie', alice.cookieHeader)
      .expect(200);

    expect(unassignedOnly.body.total).toBe(1);
    expect(unassignedOnly.body.items[0].title).toBe('Beta Backlog grooming');

    const filteredByStatusPriorityAssignee = await request(harness.httpServer)
      .get(`/api/v1/tasks?status=TODO&priority=HIGH&assigneeId=${bob.id}`)
      .set('Cookie', alice.cookieHeader)
      .expect(200);

    expect(filteredByStatusPriorityAssignee.body.total).toBe(1);
    expect(filteredByStatusPriorityAssignee.body.items[0].title).toBe(
      'Alpha Implement authentication cookies',
    );

    const aliceSearchAuth = await request(harness.httpServer)
      .get('/api/v1/tasks?q=auth')
      .set('Cookie', alice.cookieHeader)
      .expect(200);

    expect(aliceSearchAuth.body.total).toBe(1);
    expect(aliceSearchAuth.body.items[0].title).toBe(
      'Alpha Implement authentication cookies',
    );

    const adminSearchAuth = await request(harness.httpServer)
      .get('/api/v1/tasks?q=auth&sort=title:asc')
      .set('Cookie', admin.cookieHeader)
      .expect(200);

    expect(adminSearchAuth.body.total).toBe(2);
    expect(
      (adminSearchAuth.body.items as Array<{ title: string }>).map((t) => t.title),
    ).toEqual([
      'Alpha Implement authentication cookies',
      'Delta Secret authentication audit',
    ]);
  });
});

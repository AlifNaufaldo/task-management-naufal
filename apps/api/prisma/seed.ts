import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import argon2 from 'argon2';
import mongoose from 'mongoose';
import pg from 'pg';
import { PrismaClient, Role, TaskPriority, TaskStatus } from '../dist/generated/prisma/client.js';

const rootEnv = resolve(import.meta.dirname, '../../../.env');
const apiEnv = resolve(import.meta.dirname, '../.env');
if (!process.env.DATABASE_URL) {
  if (existsSync(rootEnv)) {
    process.loadEnvFile(rootEnv);
  } else if (existsSync(apiEnv)) {
    process.loadEnvFile(apiEnv);
  }
}

const USER_IDS = {
  admin: '11111111-1111-4111-8111-111111111101',
  alice: '11111111-1111-4111-8111-111111111102',
  bob: '11111111-1111-4111-8111-111111111103',
} as const;

function taskId(index: number): string {
  return `22222222-2222-4222-8222-${String(index).padStart(12, '0')}`;
}

function commentId(index: number): string {
  return `33333333-3333-4333-8333-${String(index).padStart(12, '0')}`;
}

type SeedTaskSpec = {
  index: number;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  creator: keyof typeof USER_IDS;
  assignee: keyof typeof USER_IDS | null;
  dueOffsetDays: number | null;
  createdAgoDays: number;
};

const SEED_TASKS: SeedTaskSpec[] = [
  {
    index: 1,
    title: 'Harden cookie authentication token rotation',
    description: 'Implement rotating refresh cookies and family revocation for authentication security.',
    status: TaskStatus.IN_PROGRESS,
    priority: TaskPriority.HIGH,
    creator: 'admin',
    assignee: 'alice',
    dueOffsetDays: 3,
    createdAgoDays: 14,
  },
  {
    index: 2,
    title: 'Database migration for pg_trgm search index',
    description: 'Roll out GIN trigram migration on tasks title and description columns.',
    status: TaskStatus.DONE,
    priority: TaskPriority.HIGH,
    creator: 'alice',
    assignee: 'bob',
    dueOffsetDays: -4,
    createdAgoDays: 13,
  },
  {
    index: 3,
    title: 'Design admin analytics dashboard charts',
    description: 'Build responsive event volume timeline and breakdown cards for the admin dashboard.',
    status: TaskStatus.IN_PROGRESS,
    priority: TaskPriority.HIGH,
    creator: 'admin',
    assignee: 'bob',
    dueOffsetDays: 5,
    createdAgoDays: 13,
  },
  {
    index: 4,
    title: 'Audit authentication session cookie flags',
    description: 'Verify HttpOnly, SameSite=Lax, and Secure flags across SSR authentication flows.',
    status: TaskStatus.TODO,
    priority: TaskPriority.HIGH,
    creator: 'bob',
    assignee: 'alice',
    dueOffsetDays: 2,
    createdAgoDays: 12,
  },
  {
    index: 5,
    title: 'Plan MongoDB event schema migration TTL',
    description: 'Validate 90-day TTL index behavior during staging migration rehearsal.',
    status: TaskStatus.TODO,
    priority: TaskPriority.MEDIUM,
    creator: 'admin',
    assignee: null,
    dueOffsetDays: 7,
    createdAgoDays: 12,
  },
  {
    index: 6,
    title: 'Optimize dashboard mobile filter drawer',
    description: 'Ensure task dashboard filter controls collapse cleanly below 768px viewports.',
    status: TaskStatus.IN_PROGRESS,
    priority: TaskPriority.MEDIUM,
    creator: 'alice',
    assignee: 'alice',
    dueOffsetDays: 4,
    createdAgoDays: 11,
  },
  {
    index: 7,
    title: 'Implement client sendBeacon event queue',
    description: 'Flush queued analytics payloads as application/json Blob on pagehide.',
    status: TaskStatus.DONE,
    priority: TaskPriority.HIGH,
    creator: 'bob',
    assignee: 'bob',
    dueOffsetDays: -2,
    createdAgoDays: 11,
  },
  {
    index: 8,
    title: 'Add field-level status guard for assignees',
    description: 'Allow non-creator assignees to update task status while rejecting title edits.',
    status: TaskStatus.DONE,
    priority: TaskPriority.HIGH,
    creator: 'alice',
    assignee: 'bob',
    dueOffsetDays: -3,
    createdAgoDays: 10,
  },
  {
    index: 9,
    title: 'Configure rate limiting on login endpoint',
    description: 'Protect authentication endpoints with strict throttler window limits.',
    status: TaskStatus.DONE,
    priority: TaskPriority.MEDIUM,
    creator: 'admin',
    assignee: 'alice',
    dueOffsetDays: -1,
    createdAgoDays: 10,
  },
  {
    index: 10,
    title: 'Document OpenAPI schemas for task filters',
    description: 'Annotate pagination, sort allowlist, and search query parameters in Swagger.',
    status: TaskStatus.TODO,
    priority: TaskPriority.LOW,
    creator: 'bob',
    assignee: null,
    dueOffsetDays: 10,
    createdAgoDays: 9,
  },
  {
    index: 11,
    title: 'Normalize email casing on user registration',
    description: 'Trim and lowercase user email inputs before unique constraint lookup.',
    status: TaskStatus.DONE,
    priority: TaskPriority.MEDIUM,
    creator: 'alice',
    assignee: 'alice',
    dueOffsetDays: -5,
    createdAgoDays: 9,
  },
  {
    index: 12,
    title: 'Build comment thread pagination component',
    description: 'Render chronological comments with edit and delete actions for authors.',
    status: TaskStatus.IN_PROGRESS,
    priority: TaskPriority.MEDIUM,
    creator: 'bob',
    assignee: 'alice',
    dueOffsetDays: 3,
    createdAgoDays: 8,
  },
  {
    index: 13,
    title: 'Verify PostgreSQL 18 volume mount path',
    description: 'Confirm Docker Compose persists data under /var/lib/postgresql during restarts.',
    status: TaskStatus.DONE,
    priority: TaskPriority.LOW,
    creator: 'admin',
    assignee: 'bob',
    dueOffsetDays: -6,
    createdAgoDays: 8,
  },
  {
    index: 14,
    title: 'Add single-flight 401 refresh mutex in web client',
    description: 'Prevent concurrent React Query requests from racing refresh token rotation.',
    status: TaskStatus.IN_PROGRESS,
    priority: TaskPriority.HIGH,
    creator: 'alice',
    assignee: 'bob',
    dueOffsetDays: 1,
    createdAgoDays: 7,
  },
  {
    index: 15,
    title: 'Review unassigned backlog triage rules',
    description: 'Establish weekly cadence for assigning unowned tasks across engineering.',
    status: TaskStatus.TODO,
    priority: TaskPriority.LOW,
    creator: 'admin',
    assignee: null,
    dueOffsetDays: null,
    createdAgoDays: 7,
  },
  {
    index: 16,
    title: 'Create health check probe for Postgres and Mongo',
    description: 'Return database liveness indicators from GET /api/v1/health for container checks.',
    status: TaskStatus.DONE,
    priority: TaskPriority.MEDIUM,
    creator: 'bob',
    assignee: 'bob',
    dueOffsetDays: -2,
    createdAgoDays: 6,
  },
  {
    index: 17,
    title: 'Sync task list filter state with URL params',
    description: 'Preserve status, priority, assignee, sort, and search query across reloads.',
    status: TaskStatus.IN_PROGRESS,
    priority: TaskPriority.MEDIUM,
    creator: 'alice',
    assignee: 'alice',
    dueOffsetDays: 4,
    createdAgoDays: 6,
  },
  {
    index: 18,
    title: 'Handle duplicate batch event retries gracefully',
    description: 'Catch MongoBulkWriteError E11000 duplicates and return accepted/duplicates summary.',
    status: TaskStatus.DONE,
    priority: TaskPriority.HIGH,
    creator: 'admin',
    assignee: 'alice',
    dueOffsetDays: -1,
    createdAgoDays: 5,
  },
  {
    index: 19,
    title: 'Add empty state illustrations for filtered tasks',
    description: 'Provide clear reset-filters call to action when search returns zero matches.',
    status: TaskStatus.TODO,
    priority: TaskPriority.LOW,
    creator: 'alice',
    assignee: null,
    dueOffsetDays: 12,
    createdAgoDays: 5,
  },
  {
    index: 20,
    title: 'Benchmark trigram search latency on task descriptions',
    description: 'Inspect EXPLAIN ANALYZE output for case-insensitive substring queries after migration.',
    status: TaskStatus.TODO,
    priority: TaskPriority.MEDIUM,
    creator: 'bob',
    assignee: 'alice',
    dueOffsetDays: 6,
    createdAgoDays: 4,
  },
  {
    index: 21,
    title: 'Implement dev-only live event inspector drawer',
    description: 'Display queued, sent, and acknowledged states for local instrumentation debugging.',
    status: TaskStatus.IN_PROGRESS,
    priority: TaskPriority.LOW,
    creator: 'bob',
    assignee: 'bob',
    dueOffsetDays: 8,
    createdAgoDays: 4,
  },
  {
    index: 22,
    title: 'Enforce stack-free JSON error responses',
    description: 'Strip internal stack traces in global exception filter while logging structured context.',
    status: TaskStatus.DONE,
    priority: TaskPriority.MEDIUM,
    creator: 'admin',
    assignee: 'bob',
    dueOffsetDays: -1,
    createdAgoDays: 3,
  },
  {
    index: 23,
    title: 'Write Supertest integration suite for RBAC isolation',
    description: 'Verify standard users cannot view or mutate tasks outside creator/assignee scope.',
    status: TaskStatus.TODO,
    priority: TaskPriority.HIGH,
    creator: 'alice',
    assignee: 'bob',
    dueOffsetDays: 2,
    createdAgoDays: 3,
  },
  {
    index: 24,
    title: 'Validate maximum properties payload size on events',
    description: 'Reject oversized event metadata exceeding 4096 serialized bytes.',
    status: TaskStatus.TODO,
    priority: TaskPriority.MEDIUM,
    creator: 'admin',
    assignee: 'alice',
    dueOffsetDays: 5,
    createdAgoDays: 3,
  },
  {
    index: 25,
    title: 'Add keyboard shortcut for quick task creation modal',
    description: 'Allow pressing C on the task dashboard when no input is focused.',
    status: TaskStatus.TODO,
    priority: TaskPriority.LOW,
    creator: 'bob',
    assignee: null,
    dueOffsetDays: null,
    createdAgoDays: 2,
  },
  {
    index: 26,
    title: 'Polish overdue due-date badge contrast',
    description: 'Highlight past-due incomplete tasks with accessible high-contrast badges.',
    status: TaskStatus.IN_PROGRESS,
    priority: TaskPriority.LOW,
    creator: 'alice',
    assignee: 'alice',
    dueOffsetDays: 3,
    createdAgoDays: 2,
  },
  {
    index: 27,
    title: 'Expose lightweight /users/options assignee endpoint',
    description: 'Serve id and name pairs to authenticated users without leaking email addresses.',
    status: TaskStatus.DONE,
    priority: TaskPriority.MEDIUM,
    creator: 'admin',
    assignee: 'alice',
    dueOffsetDays: -1,
    createdAgoDays: 2,
  },
  {
    index: 28,
    title: 'Test SSR proxy proactive refresh cookie forwarding',
    description: 'Ensure Next.js proxy forwards rotated Set-Cookie headers to browser and upstream.',
    status: TaskStatus.IN_PROGRESS,
    priority: TaskPriority.HIGH,
    creator: 'bob',
    assignee: 'alice',
    dueOffsetDays: 1,
    createdAgoDays: 1,
  },
  {
    index: 29,
    title: 'Prepare live event verification CLI script',
    description: 'Automate end-to-end event batch ingestion and stats assertion for npm run events:verify.',
    status: TaskStatus.TODO,
    priority: TaskPriority.MEDIUM,
    creator: 'admin',
    assignee: 'bob',
    dueOffsetDays: 4,
    createdAgoDays: 1,
  },
  {
    index: 30,
    title: 'Audit responsive table layout on dashboard',
    description: 'Verify zero horizontal overflow at 375px mobile width across task and event views.',
    status: TaskStatus.TODO,
    priority: TaskPriority.MEDIUM,
    creator: 'alice',
    assignee: 'bob',
    dueOffsetDays: 3,
    createdAgoDays: 0,
  },
];

const SEED_COMMENTS: Array<{
  index: number;
  taskIndex: number;
  author: keyof typeof USER_IDS;
  body: string;
  minutesOffset: number;
}> = [
  { index: 1, taskIndex: 1, author: 'admin', body: 'Make sure token reuse revokes the entire token family immediately.', minutesOffset: 15 },
  { index: 2, taskIndex: 1, author: 'alice', body: 'Wrapped lookup, revocation, and new token creation in a single Prisma transaction.', minutesOffset: 45 },
  { index: 3, taskIndex: 2, author: 'bob', body: 'GIN index with gin_trgm_ops is live in migration SQL and tested with ILIKE.', minutesOffset: 30 },
  { index: 4, taskIndex: 2, author: 'alice', body: 'Verified pg_indexes shows tasks_search_trgm_idx cleanly.', minutesOffset: 65 },
  { index: 5, taskIndex: 3, author: 'admin', body: 'Include daily timeline bars plus per-event-name counts for the past 14 days.', minutesOffset: 20 },
  { index: 6, taskIndex: 3, author: 'bob', body: 'Drafted aggregation pipeline grouping by UTC date string and event name.', minutesOffset: 90 },
  { index: 7, taskIndex: 4, author: 'bob', body: 'Please double-check cookie path is / so SSR routes receive refresh_token.', minutesOffset: 25 },
  { index: 8, taskIndex: 6, author: 'alice', body: 'Drawer animation and backdrop close on Escape are working smoothly.', minutesOffset: 40 },
  { index: 9, taskIndex: 7, author: 'bob', body: 'Using Blob with application/json avoids CORS preflight issues on same-origin rewrite.', minutesOffset: 50 },
  { index: 10, taskIndex: 8, author: 'alice', body: 'Added explicit DTO key inspection so non-creator assignees get 403 on extra fields.', minutesOffset: 35 },
  { index: 11, taskIndex: 8, author: 'bob', body: 'Tested PATCH with status-only payload as assignee and confirmed 200 OK.', minutesOffset: 70 },
  { index: 12, taskIndex: 9, author: 'admin', body: 'Keep test environment threshold high enough not to flake integration suites.', minutesOffset: 18 },
  { index: 13, taskIndex: 12, author: 'bob', body: 'Ordered comments ascending by createdAt so conversations read top-to-bottom.', minutesOffset: 22 },
  { index: 14, taskIndex: 12, author: 'alice', body: 'Wired optimistic cache invalidation after posting a new comment.', minutesOffset: 55 },
  { index: 15, taskIndex: 14, author: 'alice', body: 'Shared refreshPromise singleton queues parallel 401 callers behind one POST /auth/refresh.', minutesOffset: 28 },
  { index: 16, taskIndex: 14, author: 'bob', body: 'Nice—confirmed no false family revocations under 10 concurrent queries.', minutesOffset: 64 },
  { index: 17, taskIndex: 16, author: 'bob', body: 'Health endpoint checks both SELECT 1 and Mongo admin ping.', minutesOffset: 12 },
  { index: 18, taskIndex: 17, author: 'alice', body: 'Debounced search input at 300ms before pushing router query update.', minutesOffset: 33 },
  { index: 19, taskIndex: 18, author: 'admin', body: 'Confirmed unordered insertMany preserves valid events alongside duplicates.', minutesOffset: 41 },
  { index: 20, taskIndex: 20, author: 'bob', body: 'Will capture query plan once 30+ seeded tasks are loaded.', minutesOffset: 19 },
  { index: 21, taskIndex: 22, author: 'bob', body: 'Structured error logs include method, path, statusCode, and request timestamp.', minutesOffset: 27 },
  { index: 22, taskIndex: 23, author: 'alice', body: 'Covering Admin, Alice, and Bob cross-account access attempts.', minutesOffset: 48 },
  { index: 23, taskIndex: 27, author: 'alice', body: 'Dropdown populates cleanly for standard USER accounts now.', minutesOffset: 16 },
  { index: 24, taskIndex: 28, author: 'bob', body: 'Tested expired access_token + valid refresh_token on hard reload of /tasks.', minutesOffset: 52 },
  { index: 25, taskIndex: 30, author: 'alice', body: 'Cards stack vertically on mobile while desktop keeps dense table controls.', minutesOffset: 24 },
];

const SEED_EVENT_CATALOG: Array<{
  name: string;
  url: string;
  props: (i: number) => Record<string, unknown>;
}> = [
  { name: 'page_view', url: '/tasks', props: (i) => ({ path: '/tasks', referrer: i % 3 === 0 ? '/login' : '/' }) },
  { name: 'page_view', url: '/tasks/detail', props: (i) => ({ path: `/tasks/${taskId((i % 30) + 1)}` }) },
  { name: 'login', url: '/login', props: () => ({ method: 'password' }) },
  { name: 'task_created', url: '/tasks', props: (i) => ({ priority: ['LOW', 'MEDIUM', 'HIGH'][i % 3], status: 'TODO' }) },
  { name: 'task_updated', url: '/tasks/detail', props: (i) => ({ fieldsChanged: i % 2 === 0 ? ['title', 'priority'] : ['dueDate'] }) },
  { name: 'task_status_changed', url: '/tasks', props: (i) => ({ from: 'TODO', to: i % 2 === 0 ? 'IN_PROGRESS' : 'DONE' }) },
  { name: 'comment_added', url: '/tasks/detail', props: (i) => ({ taskId: taskId((i % 30) + 1), length: 42 + (i % 60) }) },
  { name: 'search_performed', url: '/tasks', props: (i) => ({ query: ['authentication', 'migration', 'dashboard', 'cookie'][i % 4], resultsCount: (i % 6) + 1 }) },
  { name: 'filter_applied', url: '/tasks', props: (i) => ({ status: ['TODO', 'IN_PROGRESS', 'DONE'][i % 3], priority: ['HIGH', 'MEDIUM'][i % 2] }) },
  { name: 'logout', url: '/tasks', props: () => ({ reason: 'user_initiated' }) },
  { name: 'register', url: '/register', props: () => ({ role: 'USER' }) },
  { name: 'task_deleted', url: '/tasks', props: (i) => ({ taskId: taskId((i % 30) + 1) }) },
];

async function seedPostgres(prisma: PrismaClient, anchorNow: Date): Promise<void> {
  const [adminHash, userHash] = await Promise.all([
    argon2.hash('Admin123!'),
    argon2.hash('User123!'),
  ]);

  const users = [
    { id: USER_IDS.admin, email: 'admin@example.com', name: 'Admin Operator', role: Role.ADMIN, passwordHash: adminHash },
    { id: USER_IDS.alice, email: 'alice@example.com', name: 'Alice Nguyen', role: Role.USER, passwordHash: userHash },
    { id: USER_IDS.bob, email: 'bob@example.com', name: 'Bob Martinez', role: Role.USER, passwordHash: userHash },
  ];

  const seededEmails = users.map((u) => u.email);
  const seededUserIds = users.map((u) => u.id);

  // Remove any conflicting non-deterministic rows for the three seed emails so reruns always converge cleanly
  const conflictingUsers = await prisma.user.findMany({
    where: {
      email: { in: seededEmails },
      id: { notIn: seededUserIds },
    },
    select: { id: true },
  });
  if (conflictingUsers.length > 0) {
    const conflictIds = conflictingUsers.map((u) => u.id);
    await prisma.comment.deleteMany({ where: { authorId: { in: conflictIds } } });
    await prisma.task.deleteMany({ where: { creatorId: { in: conflictIds } } });
    await prisma.user.deleteMany({ where: { id: { in: conflictIds } } });
  }

  for (const u of users) {
    await prisma.user.upsert({
      where: { id: u.id },
      update: {
        email: u.email,
        name: u.name,
        role: u.role,
        passwordHash: u.passwordHash,
      },
      create: u,
    });
  }

  const dayMs = 24 * 60 * 60 * 1000;
  for (const spec of SEED_TASKS) {
    const id = taskId(spec.index);
    const createdAt = new Date(anchorNow.getTime() - spec.createdAgoDays * dayMs - spec.index * 60_000);
    const dueDate =
      spec.dueOffsetDays === null
        ? null
        : new Date(anchorNow.getTime() + spec.dueOffsetDays * dayMs);

    await prisma.task.upsert({
      where: { id },
      update: {
        title: spec.title,
        description: spec.description,
        status: spec.status,
        priority: spec.priority,
        dueDate,
        creatorId: USER_IDS[spec.creator],
        assigneeId: spec.assignee ? USER_IDS[spec.assignee] : null,
      },
      create: {
        id,
        title: spec.title,
        description: spec.description,
        status: spec.status,
        priority: spec.priority,
        dueDate,
        creatorId: USER_IDS[spec.creator],
        assigneeId: spec.assignee ? USER_IDS[spec.assignee] : null,
        createdAt,
      },
    });
  }

  for (const c of SEED_COMMENTS) {
    const id = commentId(c.index);
    const parentSpec = SEED_TASKS[c.taskIndex - 1];
    const baseCreated = new Date(anchorNow.getTime() - parentSpec.createdAgoDays * dayMs);
    const createdAt = new Date(baseCreated.getTime() + c.minutesOffset * 60_000);

    await prisma.comment.upsert({
      where: { id },
      update: {
        taskId: taskId(c.taskIndex),
        authorId: USER_IDS[c.author],
        body: c.body,
      },
      create: {
        id,
        taskId: taskId(c.taskIndex),
        authorId: USER_IDS[c.author],
        body: c.body,
        createdAt,
      },
    });
  }
}

async function seedMongoEvents(anchorNow: Date): Promise<number> {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI is required to seed MongoDB events');
  }

  const conn = await mongoose.createConnection(mongoUri).asPromise();
  try {
    const schema = new mongoose.Schema(
      {
        eventId: { type: String, required: true },
        name: { type: String, required: true },
        userId: { type: String, default: null },
        anonymousId: { type: String, required: true },
        sessionId: { type: String, required: true },
        url: { type: String, required: true },
        properties: { type: mongoose.Schema.Types.Mixed, default: {} },
        clientTs: { type: Date, required: true },
        receivedAt: { type: Date, required: true },
        userAgent: { type: String, default: '' },
      },
      { collection: 'events', versionKey: false },
    );
    schema.index({ eventId: 1 }, { unique: true });
    schema.index({ name: 1, receivedAt: -1 });
    schema.index({ userId: 1, receivedAt: -1 });
    schema.index({ receivedAt: 1 }, { expireAfterSeconds: 7776000 });

    const EventModel = conn.model('Event', schema);
    await EventModel.syncIndexes();

    const userCycle: Array<string | null> = [
      USER_IDS.alice,
      USER_IDS.bob,
      USER_IDS.admin,
      USER_IDS.alice,
      null,
    ];
    const userAgents = [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
    ];

    const dayMs = 24 * 60 * 60 * 1000;
    const ops = [];
    for (let i = 1; i <= 200; i += 1) {
      const eventId = `seed-event-${String(i).padStart(3, '0')}`;
      const dayBucket = (i - 1) % 14;
      const minuteJitter = ((i * 37) % 720) * 60_000;
      const receivedAt = new Date(anchorNow.getTime() - dayBucket * dayMs - minuteJitter);
      const clientTs = new Date(receivedAt.getTime() - ((i % 5) + 1) * 250);
      const template = SEED_EVENT_CATALOG[(i - 1) % SEED_EVENT_CATALOG.length];
      const userId = template.name === 'register' ? null : userCycle[(i - 1) % userCycle.length];
      const actorSlot = (i % 6) + 1;

      const doc = {
        eventId,
        name: template.name,
        userId,
        anonymousId: `anon-seed-${String(actorSlot).padStart(2, '0')}`,
        sessionId: `sess-seed-d${String(dayBucket).padStart(2, '0')}-u${actorSlot}`,
        url: `http://localhost:3000${template.url}`,
        properties: template.props(i),
        clientTs,
        receivedAt,
        userAgent: userAgents[i % userAgents.length],
      };

      ops.push({
        updateOne: {
          filter: { eventId },
          update: { $set: doc },
          upsert: true,
        },
      });
    }

    await EventModel.bulkWrite(ops, { ordered: false });
    return await EventModel.countDocuments({ eventId: /^seed-event-/ });
  } finally {
    await conn.close();
  }
}

async function main(): Promise<void> {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    const anchorNow = new Date();
    await seedPostgres(prisma, anchorNow);

    const [usersCount, tasksCount, commentsCount, seededEventsCount] = await Promise.all([
      prisma.user.count(),
      prisma.task.count(),
      prisma.comment.count(),
      seedMongoEvents(anchorNow),
    ]);

    console.log(
      JSON.stringify({
        seeded: true,
        users: usersCount,
        tasks: tasksCount,
        comments: commentsCount,
        events: seededEventsCount,
      }),
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

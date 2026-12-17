import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const CANDIDATE_URLS = [
  'http://localhost:3000/api/v1',
  'http://localhost:4000/api/v1',
];

function extractCookieHeader(res) {
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie')]
        : [];

  const cookieMap = new Map();
  for (const raw of setCookies) {
    if (!raw) {
      continue;
    }
    const pair = raw.split(';')[0]?.trim() ?? '';
    const eqIndex = pair.indexOf('=');
    if (eqIndex === -1) {
      continue;
    }
    const name = pair.slice(0, eqIndex);
    const value = pair.slice(eqIndex + 1);
    if (value) {
      cookieMap.set(name, value);
    }
  }

  return Array.from(cookieMap.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

async function resolveBaseUrl() {
  if (process.env.VERIFY_BASE_URL) {
    const explicit = process.env.VERIFY_BASE_URL.replace(/\/+$/, '');
    try {
      const health = await fetch(`${explicit}/health`, {
        signal: AbortSignal.timeout(4000),
      });
      if (!health.ok) {
        throw new Error(`HTTP ${health.status}`);
      }
      return explicit;
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(
        `VERIFY_BASE_URL (${explicit}) is unreachable (${detail}). Start the stack with "npm run dev" first.`,
      );
    }
  }

  for (const candidate of CANDIDATE_URLS) {
    try {
      const health = await fetch(`${candidate}/health`, {
        signal: AbortSignal.timeout(3000),
      });
      if (health.ok) {
        return candidate;
      }
    } catch {
      continue;
    }
  }

  throw new Error(
    'Neither http://localhost:3000/api/v1 nor http://localhost:4000/api/v1 is reachable. Run "npm run db:up && npm run db:migrate && npm run db:seed && npm run dev" before running "npm run events:verify".',
  );
}

async function login(baseUrl, email, password) {
  const res = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Login failed for ${email} (${res.status}): ${text}`);
  }

  const body = await res.json();
  const cookieHeader = extractCookieHeader(res);
  assert.ok(cookieHeader.includes('access_token='), `missing access_token cookie for ${email}`);
  return { user: body.user, cookieHeader };
}

async function requestJson(url, init = {}) {
  const res = await fetch(url, init);
  const text = await res.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  if (!res.ok) {
    throw new Error(`Request ${init.method ?? 'GET'} ${url} failed (${res.status}): ${text}`);
  }
  return parsed;
}

function buildEvent(runTag, index, name) {
  return {
    eventId: `verify-${runTag}-${String(index).padStart(2, '0')}`,
    name,
    anonymousId: `anon-verify-${runTag}`,
    sessionId: `sess-verify-${runTag}`,
    url: 'http://localhost:3000/tasks',
    properties: {
      verificationRun: runTag,
      sequence: index,
    },
    clientTs: new Date().toISOString(),
  };
}

async function main() {
  const baseUrl = await resolveBaseUrl();
  const runTag = randomUUID().slice(0, 8);

  const adminSession = await login(baseUrl, 'admin@example.com', 'Admin123!');
  const baselineStats = await requestJson(`${baseUrl}/events/stats?days=30`, {
    headers: { Cookie: adminSession.cookieHeader },
  });
  const baselineList = await requestJson(`${baseUrl}/events?page=1&limit=1`, {
    headers: { Cookie: adminSession.cookieHeader },
  });

  const aliceSession = await login(baseUrl, 'alice@example.com', 'User123!');

  const initialFive = [
    buildEvent(runTag, 1, 'page_view'),
    buildEvent(runTag, 2, 'task_created'),
    buildEvent(runTag, 3, 'filter_applied'),
    buildEvent(runTag, 4, 'search_performed'),
    buildEvent(runTag, 5, 'comment_added'),
  ];

  const firstBatchResult = await requestJson(`${baseUrl}/events/batch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: aliceSession.cookieHeader,
    },
    body: JSON.stringify({ events: initialFive }),
  });
  assert.deepEqual(
    firstBatchResult,
    { accepted: 5, duplicates: 0 },
    'initial 5 unique authenticated events must be accepted without duplicates',
  );

  const replayPlusTwo = [
    ...initialFive,
    buildEvent(runTag, 6, 'task_updated'),
    buildEvent(runTag, 7, 'task_status_changed'),
  ];

  const replayBatchResult = await requestJson(`${baseUrl}/events/batch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: aliceSession.cookieHeader,
    },
    body: JSON.stringify({ events: replayPlusTwo }),
  });
  assert.deepEqual(
    replayBatchResult,
    { accepted: 2, duplicates: 5 },
    'replaying 5 existing events + 2 new events must accept 2 and flag 5 duplicates',
  );

  const anonymousEvent = buildEvent(runTag, 8, 'page_view');
  const anonymousBatchResult = await requestJson(`${baseUrl}/events/batch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ events: [anonymousEvent] }),
  });
  assert.deepEqual(
    anonymousBatchResult,
    { accepted: 1, duplicates: 0 },
    'anonymous batch event must be accepted',
  );

  const finalStats = await requestJson(`${baseUrl}/events/stats?days=30`, {
    headers: { Cookie: adminSession.cookieHeader },
  });
  const finalList = await requestJson(`${baseUrl}/events?page=1&limit=50`, {
    headers: { Cookie: adminSession.cookieHeader },
  });

  const statsDelta = finalStats.total - baselineStats.total;
  const listDelta = finalList.total - baselineList.total;
  assert.equal(
    statsDelta,
    8,
    `expected /events/stats total delta of 8, observed ${statsDelta}`,
  );
  assert.equal(
    listDelta,
    8,
    `expected /events list total delta of 8, observed ${listDelta}`,
  );

  const runEvents = finalList.items.filter((item) =>
    String(item.eventId).startsWith(`verify-${runTag}-`),
  );
  assert.equal(
    runEvents.length,
    8,
    `expected 8 deduplicated stored documents for run ${runTag}, observed ${runEvents.length}`,
  );

  const authenticatedDocs = runEvents.filter(
    (item) => item.eventId !== anonymousEvent.eventId,
  );
  assert.equal(authenticatedDocs.length, 7);
  for (const doc of authenticatedDocs) {
    assert.equal(
      doc.userId,
      aliceSession.user.id,
      `authenticated event ${doc.eventId} must stamp cookie userId`,
    );
  }

  const storedAnonymous = runEvents.find(
    (item) => item.eventId === anonymousEvent.eventId,
  );
  assert.ok(storedAnonymous, 'anonymous event must exist in /events response');
  assert.equal(
    storedAnonymous.userId,
    null,
    'anonymous event must store userId: null',
  );

  console.log(
    JSON.stringify(
      {
        ok: true,
        baseUrl,
        proxiedViaNextRewrite: baseUrl.includes(':3000'),
        runTag,
        baselineTotal: baselineList.total,
        finalTotal: finalList.total,
        storedDelta: listDelta,
        statsDelta,
        batches: {
          initialFive: firstBatchResult,
          replayFivePlusTwo: replayBatchResult,
          anonymousOne: anonymousBatchResult,
        },
        verifiedCookieUserId: aliceSession.user.id,
        verifiedAnonymousUserId: storedAnonymous.userId,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`events:verify failed: ${message}`);
  process.exit(1);
});

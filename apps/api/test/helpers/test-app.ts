import 'reflect-metadata';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import type { Connection } from 'mongoose';
import pg from 'pg';
import request from 'supertest';
import { resetEnvCache } from '../../src/config/env.js';
import type { PrismaService } from '../../src/database/prisma.service.js';
import { Role } from '../../src/generated/prisma/enums.js';

const API_ROOT = resolve(import.meta.dirname, '../../');
const WORKSPACE_ROOT = resolve(API_ROOT, '../../');

export const TEST_PG_DB_NAME = 'task_platform_test';
export const TEST_MONGO_DB_NAME = 'task_platform_test';

function configureIsolatedTestEnv(): void {
  const rootEnv = resolve(WORKSPACE_ROOT, '.env');
  const apiEnv = resolve(API_ROOT, '.env');
  if (existsSync(rootEnv)) {
    process.loadEnvFile(rootEnv);
  } else if (existsSync(apiEnv)) {
    process.loadEnvFile(apiEnv);
  }

  const basePgUrl =
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/task_platform?schema=public';
  const pgUrl = new URL(basePgUrl);
  pgUrl.pathname = `/${TEST_PG_DB_NAME}`;

  const baseMongoUrl =
    process.env.MONGO_URI ?? 'mongodb://localhost:27017/task_platform';
  const mongoUrl = new URL(baseMongoUrl);
  mongoUrl.pathname = `/${TEST_MONGO_DB_NAME}`;

  process.env.NODE_ENV = 'test';
  process.env.PORT = '4000';
  process.env.DATABASE_URL = pgUrl.toString();
  process.env.MONGO_URI = mongoUrl.toString();
  process.env.JWT_ACCESS_SECRET =
    process.env.JWT_ACCESS_SECRET && process.env.JWT_ACCESS_SECRET.length >= 32
      ? process.env.JWT_ACCESS_SECRET
      : 'test-access-secret-with-at-least-32-characters';
  process.env.JWT_REFRESH_SECRET =
    process.env.JWT_REFRESH_SECRET && process.env.JWT_REFRESH_SECRET.length >= 32
      ? process.env.JWT_REFRESH_SECRET
      : 'test-refresh-secret-with-at-least-32-characters';
  process.env.CORS_ORIGIN = process.env.CORS_ORIGIN ?? 'http://localhost:3000';

  resetEnvCache();
}

configureIsolatedTestEnv();

let testDatabaseProvisioned = false;

export async function ensureTestDatabasesProvisioned(): Promise<void> {
  configureIsolatedTestEnv();

  if (testDatabaseProvisioned) {
    return;
  }

  const adminUrl = new URL(process.env.DATABASE_URL!);
  adminUrl.pathname = '/postgres';
  adminUrl.search = '';

  const adminClient = new pg.Client({ connectionString: adminUrl.toString() });
  await adminClient.connect();
  try {
    const existing = await adminClient.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [TEST_PG_DB_NAME],
    );
    if (existing.rowCount === 0) {
      await adminClient.query(`CREATE DATABASE "${TEST_PG_DB_NAME}"`);
    }
  } finally {
    await adminClient.end();
  }

  const prismaBin = resolve(WORKSPACE_ROOT, 'node_modules/.bin/prisma');
  execFileSync(prismaBin, ['migrate', 'deploy'], {
    cwd: API_ROOT,
    env: {
      ...process.env,
      DATABASE_URL: process.env.DATABASE_URL,
    },
    stdio: 'pipe',
  });

  testDatabaseProvisioned = true;
}

export type TestAppHarness = {
  app: INestApplication;
  prisma: PrismaService;
  mongoConnection: Connection;
  httpServer: Parameters<typeof request>[0];
  resetState: () => Promise<void>;
  close: () => Promise<void>;
};

export async function createTestApp(): Promise<TestAppHarness> {
  await ensureTestDatabasesProvisioned();

  const [{ AppModule }, { configureApp }, { PrismaService: PrismaServiceClass }] =
    await Promise.all([
      import('../../src/app.module.js'),
      import('../../src/bootstrap.js'),
      import('../../src/database/prisma.service.js'),
    ]);

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();

  const prisma = app.get(PrismaServiceClass);
  const mongoConnection = app.get<Connection>(getConnectionToken());

  const resetState = async (): Promise<void> => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "comments", "tasks", "refresh_tokens", "users" RESTART IDENTITY CASCADE;',
    );
    await mongoConnection.collection('events').deleteMany({});
  };

  await resetState();

  return {
    app,
    prisma,
    mongoConnection,
    httpServer: app.getHttpServer(),
    resetState,
    close: async () => {
      await app.close();
    },
  };
}

export type ParsedAuthCookies = {
  rawHeader: string[];
  accessToken: string | null;
  refreshToken: string | null;
  cookieHeader: string;
};

export function extractCookies(setCookieHeader: string[] | string | undefined): ParsedAuthCookies {
  const rawHeader = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : typeof setCookieHeader === 'string'
      ? [setCookieHeader]
      : [];

  let accessToken: string | null = null;
  let refreshToken: string | null = null;

  for (const entry of rawHeader) {
    const firstPair = entry.split(';')[0]?.trim() ?? '';
    const eqIdx = firstPair.indexOf('=');
    if (eqIdx === -1) {
      continue;
    }
    const name = firstPair.slice(0, eqIdx);
    const value = decodeURIComponent(firstPair.slice(eqIdx + 1));
    if (name === 'access_token') {
      accessToken = value || null;
    } else if (name === 'refresh_token') {
      refreshToken = value || null;
    }
  }

  const pairs: string[] = [];
  if (accessToken) {
    pairs.push(`access_token=${encodeURIComponent(accessToken)}`);
  }
  if (refreshToken) {
    pairs.push(`refresh_token=${encodeURIComponent(refreshToken)}`);
  }

  return {
    rawHeader,
    accessToken,
    refreshToken,
    cookieHeader: pairs.join('; '),
  };
}

export type SeededActor = {
  id: string;
  email: string;
  name: string;
  role: Role;
  password: string;
  cookieHeader: string;
  cookies: ParsedAuthCookies;
};

export async function createAuthenticatedActor(
  harness: TestAppHarness,
  params: {
    email: string;
    name: string;
    password?: string;
    role?: Role;
  },
): Promise<SeededActor> {
  const password = params.password ?? 'TestPass123!';
  const role = params.role ?? Role.USER;
  const email = params.email.trim().toLowerCase();
  const passwordHash = await argon2.hash(password);

  const created = await harness.prisma.user.create({
    data: {
      email,
      name: params.name,
      passwordHash,
      role,
    },
  });

  const loginRes = await request(harness.httpServer)
    .post('/api/v1/auth/login')
    .send({ email, password })
    .expect(200);

  const cookies = extractCookies(loginRes.headers['set-cookie']);

  return {
    id: created.id,
    email: created.email,
    name: created.name,
    role: created.role,
    password,
    cookieHeader: cookies.cookieHeader,
    cookies,
  };
}

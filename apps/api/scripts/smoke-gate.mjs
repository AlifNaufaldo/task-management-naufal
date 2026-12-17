import 'reflect-metadata';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaPg } from '@prisma/adapter-pg';
import argon2 from 'argon2';
import mongoose from 'mongoose';
import pg from 'pg';

const rootEnv = resolve(import.meta.dirname, '../../../.env');
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

class SmokeController {
  ping() {
    return { ok: true };
  }
}
Controller('smoke')(SmokeController);
const pingDesc = Object.getOwnPropertyDescriptor(SmokeController.prototype, 'ping');
Get()(SmokeController.prototype, 'ping', pingDesc);
Object.defineProperty(SmokeController.prototype, 'ping', pingDesc);

class SmokeModule {}
Module({ controllers: [SmokeController] })(SmokeModule);

async function run() {
  // 1. Node 26 ABI 147 check
  assert.ok(process.versions.node.startsWith('26.'), `Expected Node 26.x, got ${process.versions.node}`);
  assert.equal(process.versions.modules, '147', `Expected ABI 147, got ${process.versions.modules}`);
  console.log(`[PASS] 1/5 Node ${process.versions.node} ABI ${process.versions.modules}`);

  // 2. NestJS 12 app boot & HTTP response
  const app = await NestFactory.create(SmokeModule, { logger: false });
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  const res = await fetch(`${url}/smoke`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body, { ok: true });
  await app.close();
  console.log(`[PASS] 2/5 NestJS 12 HTTP boot & response (${url}/smoke)`);

  // 3. argon2 hash and verify
  const hash = await argon2.hash('SmokeTestPassword123!');
  assert.equal(await argon2.verify(hash, 'SmokeTestPassword123!'), true);
  assert.equal(await argon2.verify(hash, 'WrongPassword'), false);
  console.log('[PASS] 3/5 argon2 native hash & verify');

  // 4. Prisma 7 @prisma/adapter-pg + pg on Postgres 18
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  assert.ok(adapter, 'PrismaPg adapter instantiated');
  const driverAdapter = await adapter.connect();
  const pgResult = await driverAdapter.queryRaw({ sql: 'SELECT version()', args: [], argTypes: [] });
  const versionRow = pgResult.rows[0]?.[0] ?? '';
  assert.match(String(versionRow), /PostgreSQL 18/, `Expected PostgreSQL 18, got ${versionRow}`);
  await driverAdapter.dispose();
  await pool.end();
  console.log(`[PASS] 4/5 Prisma 7 @prisma/adapter-pg query on Postgres 18 (${String(versionRow).split(',')[0]})`);

  // 5. Mongoose 8 connect, insert, read, delete on Mongo 8.0
  const conn = await mongoose.createConnection(process.env.MONGO_URI).asPromise();
  const SmokeModel = conn.model(
    'SmokeCheck',
    new mongoose.Schema({ probe: { type: String, required: true } }, { collection: '_smoke_checks' }),
  );
  const created = await SmokeModel.create({ probe: 'node26-mongo8' });
  const fetched = await SmokeModel.findById(created._id).lean();
  assert.equal(fetched?.probe, 'node26-mongo8');
  await SmokeModel.deleteOne({ _id: created._id });
  const afterDelete = await SmokeModel.countDocuments({ _id: created._id });
  assert.equal(afterDelete, 0);
  await conn.close();
  console.log('[PASS] 5/5 Mongoose 8 connect, insert, read, delete on Mongo 8.0');
}

run().catch((err) => {
  console.error('[FAIL] Smoke gate failed:', err);
  process.exit(1);
});

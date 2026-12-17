import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { AppController, AppModule } from './app.module.js';
import { validateEnv } from './config/env.js';

describe('AppModule & env validation', () => {
  let closeFn: (() => Promise<void>) | null = null;

  afterEach(async () => {
    if (closeFn) {
      await closeFn();
      closeFn = null;
    }
  });

  it('resolves AppController and returns service metadata', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    closeFn = () => moduleRef.close();

    const controller = moduleRef.get(AppController);
    expect(controller.getRoot()).toEqual({
      service: 'task-platform-api',
      status: 'ok',
    });
  });

  it('rejects missing or short JWT secrets at boot validation', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        PORT: '4000',
        DATABASE_URL: 'postgresql://localhost:5432/db',
        MONGO_URI: 'mongodb://localhost:27017/db',
        JWT_ACCESS_SECRET: 'too-short',
        JWT_REFRESH_SECRET: 'a'.repeat(32),
        CORS_ORIGIN: 'http://localhost:3000',
      }),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });
});

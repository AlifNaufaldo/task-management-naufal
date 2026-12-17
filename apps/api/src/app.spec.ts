import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { AppController, AppModule } from './app.module.js';

describe('AppModule', () => {
  it('resolves AppController and returns service metadata', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const controller = moduleRef.get(AppController);
    expect(controller.getRoot()).toEqual({
      service: 'task-platform-api',
      status: 'ok',
    });
  });
});

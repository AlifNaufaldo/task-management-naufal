import { describe, expect, it } from 'vitest';
import {
  buildContinuousDayTimeline,
  classifyBulkInsertError,
} from './events.idempotency.js';

describe('Events idempotency and timeline helpers', () => {
  it('converts Mongo driver 6 nested writeErrors[].err.code === 11000 into accepted/duplicates counts', () => {
    const driver6Err = {
      name: 'MongoBulkWriteError',
      code: 11000,
      writeErrors: [{ index: 0, err: { code: 11000 } }, { index: 1, err: { code: 11000 } }],
    };
    expect(classifyBulkInsertError(5, driver6Err)).toEqual({
      kind: 'ok',
      accepted: 3,
      duplicates: 2,
    });

    const flatErr = {
      name: 'MongoBulkWriteError',
      code: 11000,
      writeErrors: [{ code: 11000 }],
    };
    expect(classifyBulkInsertError(3, flatErr)).toEqual({
      kind: 'ok',
      accepted: 2,
      duplicates: 1,
    });
  });

  it('rejects mixed writeErrors containing non-11000 failures', () => {
    const err = {
      name: 'MongoBulkWriteError',
      writeErrors: [{ err: { code: 11000 } }, { err: { code: 121 } }],
    };
    expect(classifyBulkInsertError(5, err).kind).toBe('error');
  });

  it('fills zero-count days across the requested UTC window', () => {
    const anchor = new Date('2026-12-17T15:30:00.000Z');
    const timeline = buildContinuousDayTimeline(anchor, 3, [
      { _id: '2026-12-15', count: 4 },
      { _id: '2026-12-17', count: 9 },
    ]);
    expect(timeline).toEqual([
      { date: '2026-12-15', count: 4 },
      { date: '2026-12-16', count: 0 },
      { date: '2026-12-17', count: 9 },
    ]);
  });
});

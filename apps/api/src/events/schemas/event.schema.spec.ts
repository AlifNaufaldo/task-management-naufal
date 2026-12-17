import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { ALLOWED_EVENT_NAMES, EventSchema } from './event.schema.js';

describe('EventSchema', () => {
  it('defines required indexes including unique eventId and 90-day TTL on receivedAt', () => {
    const indexes = EventSchema.indexes();

    expect(ALLOWED_EVENT_NAMES).toContain('page_view');
    expect(ALLOWED_EVENT_NAMES).toContain('task_status_changed');

    const uniqueEventId = indexes.find(
      ([fields, opts]) => fields.eventId === 1 && opts?.unique === true,
    );
    const byNameReceived = indexes.find(
      ([fields]) => fields.name === 1 && fields.receivedAt === -1,
    );
    const byUserReceived = indexes.find(
      ([fields]) => fields.userId === 1 && fields.receivedAt === -1,
    );
    const ttlReceived = indexes.find(
      ([fields, opts]) => fields.receivedAt === 1 && opts?.expireAfterSeconds === 7776000,
    );

    expect(uniqueEventId).toBeDefined();
    expect(byNameReceived).toBeDefined();
    expect(byUserReceived).toBeDefined();
    expect(ttlReceived).toBeDefined();
  });
});

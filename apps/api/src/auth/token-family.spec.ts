import { describe, expect, it } from 'vitest';
import {
  classifyRefreshToken,
  generateRefreshToken,
  hashRefreshToken,
} from './token-family.js';

describe('token-family state machine', () => {
  const now = new Date('2026-12-17T10:00:00.000Z');

  it('classifies missing tokens', () => {
    expect(classifyRefreshToken(null, now)).toEqual({ kind: 'missing' });
  });

  it('flags revoked tokens as reuse with familyId', () => {
    expect(
      classifyRefreshToken(
        {
          id: 't1',
          userId: 'u1',
          familyId: 'fam-1',
          expiresAt: new Date('2026-12-24T10:00:00.000Z'),
          revokedAt: new Date('2026-12-17T09:59:00.000Z'),
        },
        now,
      ),
    ).toEqual({ kind: 'reuse', familyId: 'fam-1' });
  });

  it('classifies unrevoked past-expiry tokens as expired', () => {
    expect(
      classifyRefreshToken(
        {
          id: 't2',
          userId: 'u1',
          familyId: 'fam-2',
          expiresAt: new Date('2026-12-17T09:59:59.000Z'),
          revokedAt: null,
        },
        now,
      ),
    ).toEqual({ kind: 'expired', id: 't2', alreadyRevoked: false });
  });

  it('classifies valid tokens as active and hashes deterministically', () => {
    const raw = generateRefreshToken();
    expect(raw.length).toBeGreaterThanOrEqual(64);
    expect(hashRefreshToken(raw)).toHaveLength(64);
    expect(hashRefreshToken(raw)).toBe(hashRefreshToken(raw));

    expect(
      classifyRefreshToken(
        {
          id: 't3',
          userId: 'u1',
          familyId: 'fam-3',
          expiresAt: new Date('2026-12-24T10:00:00.000Z'),
          revokedAt: null,
        },
        now,
      ),
    ).toEqual({ kind: 'active', id: 't3', userId: 'u1', familyId: 'fam-3' });
  });
});

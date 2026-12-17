import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { REFRESH_TOKEN_TTL_MS } from './cookie.util.js';

export type RefreshTokenState =
  | { kind: 'missing' }
  | { kind: 'reuse'; familyId: string }
  | { kind: 'expired'; id: string; alreadyRevoked: boolean }
  | { kind: 'active'; id: string; userId: string; familyId: string };

export type StoredRefreshToken = {
  id: string;
  userId: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
};

export function generateRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

export function hashRefreshToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function newTokenFamilyId(): string {
  return randomUUID();
}

export function computeRefreshExpiry(now: Date): Date {
  return new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);
}

export function classifyRefreshToken(
  token: StoredRefreshToken | null,
  now: Date,
): RefreshTokenState {
  if (!token) {
    return { kind: 'missing' };
  }
  if (token.revokedAt !== null) {
    return { kind: 'reuse', familyId: token.familyId };
  }
  if (token.expiresAt.getTime() <= now.getTime()) {
    return { kind: 'expired', id: token.id, alreadyRevoked: false };
  }
  return {
    kind: 'active',
    id: token.id,
    userId: token.userId,
    familyId: token.familyId,
  };
}

import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestApp,
  extractCookies,
  type TestAppHarness,
} from './helpers/test-app.js';

describe('Auth endpoints & rotating refresh token family security (e2e)', () => {
  let harness: TestAppHarness;

  beforeAll(async () => {
    harness = await createTestApp();
  });

  beforeEach(async () => {
    await harness.resetState();
  });

  afterAll(async () => {
    await harness.close();
  });

  it('registers USER with normalized lowercase email, issues HttpOnly cookies, and rejects duplicate email with 409', async () => {
    const registerRes = await request(harness.httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: '  Alice.Example@Domain.COM  ',
        name: 'Alice Example',
        password: 'Password123!',
      })
      .expect(201);

    expect(registerRes.body).toEqual({
      user: {
        id: expect.any(String),
        email: 'alice.example@domain.com',
        name: 'Alice Example',
        role: 'USER',
      },
    });

    const cookies = extractCookies(registerRes.headers['set-cookie']);
    expect(cookies.accessToken).toBeTruthy();
    expect(cookies.refreshToken).toBeTruthy();
    expect(
      cookies.rawHeader.some(
        (h) => h.startsWith('access_token=') && /HttpOnly/i.test(h) && /SameSite=Lax/i.test(h),
      ),
    ).toBe(true);
    expect(
      cookies.rawHeader.some(
        (h) => h.startsWith('refresh_token=') && /HttpOnly/i.test(h) && /SameSite=Lax/i.test(h),
      ),
    ).toBe(true);

    await request(harness.httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'ALICE.EXAMPLE@domain.com',
        name: 'Duplicate Alice',
        password: 'Password123!',
      })
      .expect(409);

    await request(harness.httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'attacker@domain.com',
        name: 'Attacker',
        password: 'Password123!',
        role: 'ADMIN',
      })
      .expect(400);
  });

  it('authenticates valid login credentials, rejects wrong password with 401, and enforces /auth/me cookie auth', async () => {
    await request(harness.httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'member@example.com',
        name: 'Member User',
        password: 'ValidPassword123!',
      })
      .expect(201);

    await request(harness.httpServer)
      .post('/api/v1/auth/login')
      .send({
        email: 'member@example.com',
        password: 'WrongPassword999!',
      })
      .expect(401);

    await request(harness.httpServer).get('/api/v1/auth/me').expect(401);

    const loginRes = await request(harness.httpServer)
      .post('/api/v1/auth/login')
      .send({
        email: '  MEMBER@example.com ',
        password: 'ValidPassword123!',
      })
      .expect(200);

    const cookies = extractCookies(loginRes.headers['set-cookie']);
    expect(cookies.accessToken).toBeTruthy();
    expect(cookies.refreshToken).toBeTruthy();

    const meRes = await request(harness.httpServer)
      .get('/api/v1/auth/me')
      .set('Cookie', `access_token=${encodeURIComponent(cookies.accessToken!)}`)
      .expect(200);

    expect(meRes.body).toEqual({
      id: loginRes.body.user.id,
      email: 'member@example.com',
      name: 'Member User',
      role: 'USER',
      createdAt: expect.any(String),
    });
  });

  it('rotates refresh tokens and revokes the entire token family when a spent refresh token is replayed', async () => {
    const registerRes = await request(harness.httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'rotate@example.com',
        name: 'Rotate User',
        password: 'ValidPassword123!',
      })
      .expect(201);

    const initialCookies = extractCookies(registerRes.headers['set-cookie']);
    expect(initialCookies.refreshToken).toBeTruthy();

    const rotatedRes = await request(harness.httpServer)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${encodeURIComponent(initialCookies.refreshToken!)}`)
      .expect(200);

    const rotatedCookies = extractCookies(rotatedRes.headers['set-cookie']);
    expect(rotatedCookies.accessToken).toBeTruthy();
    expect(rotatedCookies.refreshToken).toBeTruthy();
    expect(rotatedCookies.refreshToken).not.toBe(initialCookies.refreshToken);

    await request(harness.httpServer)
      .get('/api/v1/auth/me')
      .set('Cookie', `access_token=${encodeURIComponent(rotatedCookies.accessToken!)}`)
      .expect(200);

    const replayRes = await request(harness.httpServer)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${encodeURIComponent(initialCookies.refreshToken!)}`)
      .expect(401);

    const clearedOnReplay = extractCookies(replayRes.headers['set-cookie']);
    expect(clearedOnReplay.accessToken).toBeNull();
    expect(clearedOnReplay.refreshToken).toBeNull();

    await request(harness.httpServer)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${encodeURIComponent(rotatedCookies.refreshToken!)}`)
      .expect(401);
  });

  it('revokes refresh token and clears cookies on logout', async () => {
    const registerRes = await request(harness.httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'logout@example.com',
        name: 'Logout User',
        password: 'ValidPassword123!',
      })
      .expect(201);

    const cookies = extractCookies(registerRes.headers['set-cookie']);

    const logoutRes = await request(harness.httpServer)
      .post('/api/v1/auth/logout')
      .set('Cookie', cookies.cookieHeader)
      .expect(200);

    expect(logoutRes.body).toEqual({ ok: true });
    const cleared = extractCookies(logoutRes.headers['set-cookie']);
    expect(cleared.accessToken).toBeNull();
    expect(cleared.refreshToken).toBeNull();

    await request(harness.httpServer)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${encodeURIComponent(cookies.refreshToken!)}`)
      .expect(401);
  });
});

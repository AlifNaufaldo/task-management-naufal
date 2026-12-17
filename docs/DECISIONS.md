# Architecture & Security Decisions

## 1. Dual-Database Split (PostgreSQL 18 + MongoDB 8.0)

- **PostgreSQL 18 (`Prisma 7` + `@prisma/adapter-pg`)** stores transactional, relational entities: `User`, `RefreshToken`, `Task`, and `Comment`. A custom migration enables `pg_trgm` GIN indexes on `Task.title` and `Task.description` for fast case-insensitive search.
- **MongoDB 8.0 (`Mongoose 8`)** stores append-heavy client telemetry (`Event` collection) with a unique index on `eventId` and compound indexes for `receivedAt` + `name` aggregations.

## 2. Cookie-Based Authentication & Refresh Token Rotation

- **Access Token (`access_token`)**: Short-lived JWT (`15m`), stored in an `HttpOnly; SameSite=Lax; Path=/` cookie (`Secure` in `NODE_ENV=production`).
- **Refresh Token (`refresh_token`)**: Cryptographically random token (`7d`), stored **SHA-256 hashed** in PostgreSQL with a `familyId`.
- **Reuse Detection**: `AuthService.refresh` atomically revokes the presented token inside a `$transaction` (`updateMany({ where: { id, revokedAt: null } })`). Presenting an already-revoked token wipes the entire `familyId` and clears cookies (`401`).
- **Next.js `proxy.ts` Verification**: Middleware validates `access_token` expiry and HS256 signature (via Web Crypto `crypto.subtle` when `JWT_ACCESS_SECRET` is present) before trusting cookie presence, triggering silent `/api/v1/auth/refresh` on protected routes when expired.
- **Client Single-Flight Mutex**: `apps/web/src/lib/api-client.ts` deduplicates concurrent `401` refresh calls so parallel React Query requests share one rotation.

## 3. RBAC & Field-Level Authorization

- **Task Visibility**: `ADMIN` sees all tasks; `USER` sees only tasks where `creatorId === user.id || assigneeId === user.id`.
- **Field-Level Mutation Guard**: `ADMIN` and `creator` can update all task fields and delete tasks. Non-creator `assignee` users can update **only `status`** (`403` if any other field is included).
- **Sanitized User Directory**: `GET /users` is restricted to `ADMIN` (`RolesGuard`), while `GET /users/options` returns only `{ id, name }` for authenticated assignee dropdowns.

## 4. Transport, CORS & Startup Hardening

- **Strict Credentialed CORS**: `CORS_ORIGIN` is parsed into explicit origins (trailing slashes stripped, `*` rejected when `credentials: true`), with explicit `methods` and `allowedHeaders`.
- **Production Swagger Guard**: `/docs` and `/docs-json` are mounted only when `NODE_ENV !== 'production'`.
- **Database Readiness**: `docker compose up -d --wait` gates on DB healthchecks, and `PrismaService.onModuleInit` retries initial `$connect()` up to 8 times (1s interval) to absorb container warm-up lag.

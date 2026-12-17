# Task Management Platform

Full-stack task management and telemetry workspace built with **NestJS 12**, **Prisma 7 + PostgreSQL 18**, **Mongoose 8 + MongoDB 8.0**, and **Next.js 16.5.2 (App Router)**.

---

## Quick Start

**Prerequisites:** Node.js `>=26` (`.nvmrc` = `26`) and Docker Desktop / Docker Engine.

```bash
# 1. Copy environment variables
cp .env.example .env

# 2. Install workspace dependencies
npm ci

# 3. Start databases (with healthcheck wait), run migrations, and seed demo data
npm run setup

# 4. Start API (:4000) and Web (:3000) in parallel
npm run dev
```

Open **http://localhost:3000** in your browser.

### Seeded Demo Accounts

| Role | Email | Password |
|---|---|---|
| `ADMIN` | `admin@example.com` | `Admin123!` |
| `USER` | `alice@example.com` | `User123!` |
| `USER` | `bob@example.com` | `User123!` |

---

## Ports & CORS Configuration

| Service | Port | URL / Connection | Notes |
|---|---:|---|---|
| **Web (`apps/web`)** | `3000` | `http://localhost:3000` | Proxies `/api/*` to `API_INTERNAL_URL` (`next.config.ts`) |
| **API (`apps/api`)** | `4000` | `http://localhost:4000/api/v1` | Swagger `/docs` enabled when `NODE_ENV !== 'production'` |
| **PostgreSQL 18** | `5432` | `postgresql://postgres:postgres@localhost:5432/task_platform?schema=public` | Users, refresh tokens, tasks, comments |
| **MongoDB 8.0** | `27017` | `mongodb://localhost:27017/task_platform` | Idempotent event telemetry & daily stats |

- **Credentialed CORS (`CORS_ORIGIN`)**: `apps/api/src/bootstrap.ts` enforces explicit origins from `CORS_ORIGIN` (comma-separated, trailing slashes stripped, wildcards `*` rejected) with `credentials: true` and `methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS']`.
- **Database Readiness**: `docker compose up -d --wait` waits for both Postgres and Mongo healthchecks before migrations/seeds run, and `PrismaService.onModuleInit` retries initial Postgres connections (8 attempts × 1s) so transient startup delays never crash the API.

---

## Scripts

| Command | Purpose |
|---|---|
| `npm run setup` | Start Docker DBs (`--wait`), run Prisma migrations, and seed sample data |
| `npm run dev` | Run `apps/api` (`:4000`) and `apps/web` (`:3000`) concurrently |
| `npm run lint` | Run `oxlint` across API, Web, and scripts |
| `npm test` | Run API integration/unit suites (26 tests) + Web unit suites (18 tests) |
| `npm run build` | Build both `apps/api` and `apps/web` |
| `npm run events:verify` | Run live end-to-end event batch ingestion & stats verification |
| `npm run db:down` | Stop Docker Compose services |

---

## Development & Agent Workflow

This repository follows a structured, stop-on-red incremental workflow:

1. **Granular Conventional Commits**: Changes are split by concern (`chore:`, `feat:`, `fix:`, `refactor:`, `test:`, `docs:`) rather than monolithic commits.
2. **Exact Dependency Pins**: `.npmrc` enforces `save-exact=true` with `package-lock.json` committed.
3. **Verification Gate Before Commit**: Every change must pass `npm run lint`, `npm test`, and `npm run build` (`tsc --noEmit` for API when the dev watcher is active).
4. **Further Reading**:
   - [Architecture & Security Decisions](docs/DECISIONS.md)
   - [Event Tracking & Telemetry Guide](docs/EVENT_TRACKING.md)

# Event Tracking & Telemetry Guide

## Pipeline Overview

```text
Browser (tracker.ts)
  └─▶ Batched queue (POST /api/v1/events/batch, sendBeacon JSON Blob on unload)
        └─▶ NestJS EventsController (OptionalJwtAuthGuard + Throttler 240/min)
              └─▶ EventsService.ingestBatch (intra-batch + MongoDB 11000 dedupe)
                    └─▶ MongoDB 8.0 (`events` collection)
                          └─▶ GET /api/v1/events & /api/v1/events/stats (ADMIN)
                                └─▶ /admin/events dashboard
```

## Allowed Event Names

Defined in `apps/api/src/events/schemas/event.schema.ts` and `apps/web/src/lib/types.ts`:

- `page_view`
- `login`, `logout`, `register`
- `task_created`, `task_updated`, `task_status_changed`, `task_deleted`
- `comment_added`
- `search_performed`, `filter_applied`

## Idempotency & Validation

- **Batch limits**: 1–50 events per request (`BatchEventsDto`).
- **Payload cap**: `properties` must be a plain object serializing to `<= 4096` UTF-8 bytes (`@MaxSerializedBytes(4096)`).
- **Deduplication**:
  1. Intra-batch duplicate `eventId` values are counted and skipped before database write.
  2. MongoDB enforces a unique index on `eventId`; `insertMany(..., { ordered: false })` classifies `MongoBulkWriteError` code `11000` via `classifyBulkInsertError` and returns `{ accepted, duplicates }` without failing the batch.

## Live Verification

With the API running (`npm run dev`), run:

```bash
npm run events:verify
```

This executes `scripts/verify-events.mjs` to ingest a live batch, verify duplicate `eventId` idempotency, and assert `/api/v1/events` + `/api/v1/events/stats` as `ADMIN`.

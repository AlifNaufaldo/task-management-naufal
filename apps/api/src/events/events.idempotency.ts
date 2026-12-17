export type BatchInsertOutcome =
  | { kind: 'ok'; accepted: number; duplicates: number }
  | { kind: 'error'; error: unknown };

type WriteErrorEntryLike = {
  code?: unknown;
  err?: { code?: unknown };
};

type BulkWriteErrorLike = {
  name?: unknown;
  code?: unknown;
  writeErrors?: WriteErrorEntryLike[];
  result?: { writeErrors?: WriteErrorEntryLike[] };
};

function extractWriteErrorCode(entry: WriteErrorEntryLike | undefined): unknown {
  return entry?.code ?? entry?.err?.code;
}

export function classifyBulkInsertError(
  batchSize: number,
  err: unknown,
): BatchInsertOutcome {
  if (typeof err !== 'object' || err === null) {
    return { kind: 'error', error: err };
  }

  const candidate = err as BulkWriteErrorLike;
  const isDuplicateErrorContainer =
    candidate.name === 'MongoBulkWriteError' || candidate.code === 11000;

  if (!isDuplicateErrorContainer) {
    return { kind: 'error', error: err };
  }

  const writeErrors = Array.isArray(candidate.writeErrors)
    ? candidate.writeErrors
    : Array.isArray(candidate.result?.writeErrors)
      ? candidate.result.writeErrors
      : [];

  if (writeErrors.length === 0) {
    if (candidate.code === 11000 && batchSize === 1) {
      return { kind: 'ok', accepted: 0, duplicates: 1 };
    }
    return { kind: 'error', error: err };
  }

  const allDuplicates = writeErrors.every(
    (we) => extractWriteErrorCode(we) === 11000,
  );
  if (!allDuplicates) {
    return { kind: 'error', error: err };
  }

  const duplicates = Math.min(batchSize, writeErrors.length);
  return {
    kind: 'ok',
    accepted: Math.max(0, batchSize - duplicates),
    duplicates,
  };
}

export function buildContinuousDayTimeline(
  anchorNow: Date,
  days: number,
  rawBuckets: Array<{ _id: string; count: number }>,
): Array<{ date: string; count: number }> {
  const countsByDate = new Map<string, number>();
  for (const row of rawBuckets) {
    countsByDate.set(row._id, row.count);
  }

  const utcMidnightToday = Date.UTC(
    anchorNow.getUTCFullYear(),
    anchorNow.getUTCMonth(),
    anchorNow.getUTCDate(),
  );
  const dayMs = 24 * 60 * 60 * 1000;

  const timeline: Array<{ date: string; count: number }> = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const dayDate = new Date(utcMidnightToday - offset * dayMs);
    const key = dayDate.toISOString().slice(0, 10);
    timeline.push({
      date: key,
      count: countsByDate.get(key) ?? 0,
    });
  }

  return timeline;
}

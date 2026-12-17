import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { FilterQuery, Model } from 'mongoose';
import type {
  BatchEventsDto,
  EventStatsQueryDto,
  ListEventsQueryDto,
} from './dto/events.dto.js';
import {
  buildContinuousDayTimeline,
  classifyBulkInsertError,
} from './events.idempotency.js';
import { Event, type EventDocument } from './schemas/event.schema.js';

@Injectable()
export class EventsService {
  constructor(
    @InjectModel(Event.name) private readonly eventModel: Model<EventDocument>,
  ) {}

  async ingestBatch(params: {
    dto: BatchEventsDto;
    userId: string | null;
    userAgent: string;
  }): Promise<{ accepted: number; duplicates: number }> {
    const receivedAt = new Date();
    const seenEventIds = new Set<string>();
    let intraBatchDuplicates = 0;

    const docs: Array<Event> = [];
    for (const item of params.dto.events) {
      if (seenEventIds.has(item.eventId)) {
        intraBatchDuplicates += 1;
        continue;
      }
      seenEventIds.add(item.eventId);
      docs.push({
        eventId: item.eventId,
        name: item.name,
        userId: params.userId,
        anonymousId: item.anonymousId,
        sessionId: item.sessionId,
        url: item.url,
        properties: item.properties ?? {},
        clientTs: new Date(item.clientTs),
        receivedAt,
        userAgent: params.userAgent,
      });
    }

    if (docs.length === 0) {
      return { accepted: 0, duplicates: intraBatchDuplicates };
    }

    try {
      await this.eventModel.insertMany(docs, { ordered: false });
      return {
        accepted: docs.length,
        duplicates: intraBatchDuplicates,
      };
    } catch (err) {
      const outcome = classifyBulkInsertError(docs.length, err);
      if (outcome.kind === 'ok') {
        return {
          accepted: outcome.accepted,
          duplicates: outcome.duplicates + intraBatchDuplicates,
        };
      }
      throw err;
    }
  }

  async list(query: ListEventsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const filter: FilterQuery<EventDocument> = {};

    if (query.name) {
      filter.name = query.name;
    }
    if (query.userId) {
      filter.userId = query.userId;
    }
    if (query.from || query.to) {
      const range: { $gte?: Date; $lte?: Date } = {};
      if (query.from) {
        range.$gte = new Date(query.from);
      }
      if (query.to) {
        range.$lte = new Date(query.to);
      }
      filter.receivedAt = range;
    }

    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.eventModel
        .find(filter)
        .sort({ receivedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.eventModel.countDocuments(filter).exec(),
    ]);

    return {
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async stats(query: EventStatsQueryDto) {
    const days = query.days ?? 14;
    const now = new Date();
    const utcMidnightToday = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
    );
    const dayMs = 24 * 60 * 60 * 1000;
    const windowStart = new Date(utcMidnightToday - (days - 1) * dayMs);

    const matchStage: Record<string, unknown> = {
      receivedAt: { $gte: windowStart },
    };
    if (query.name) {
      matchStage.name = query.name;
    }

    const [result] = await this.eventModel
      .aggregate<{
        totals: Array<{ total: number }>;
        byName: Array<{ _id: string; count: number }>;
        byDay: Array<{ _id: string; count: number }>;
        uniqueUsers: Array<{ count: number }>;
        uniqueSessions: Array<{ count: number }>;
      }>([
        { $match: matchStage },
        {
          $facet: {
            totals: [{ $count: 'total' }],
            byName: [
              { $group: { _id: '$name', count: { $sum: 1 } } },
              { $sort: { count: -1, _id: 1 } },
            ],
            byDay: [
              {
                $group: {
                  _id: {
                    $dateToString: {
                      format: '%Y-%m-%d',
                      date: '$receivedAt',
                      timezone: 'UTC',
                    },
                  },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ],
            uniqueUsers: [
              { $match: { userId: { $ne: null } } },
              { $group: { _id: '$userId' } },
              { $count: 'count' },
            ],
            uniqueSessions: [
              { $group: { _id: '$sessionId' } },
              { $count: 'count' },
            ],
          },
        },
      ])
      .exec();

    return {
      total: result?.totals[0]?.total ?? 0,
      byName: (result?.byName ?? []).map((entry) => ({
        name: entry._id,
        count: entry.count,
      })),
      byDay: buildContinuousDayTimeline(now, days, result?.byDay ?? []),
      uniqueUsers: result?.uniqueUsers[0]?.count ?? 0,
      uniqueSessions: result?.uniqueSessions[0]?.count ?? 0,
    };
  }
}

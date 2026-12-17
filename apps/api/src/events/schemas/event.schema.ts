import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export const ALLOWED_EVENT_NAMES = [
  'page_view',
  'login',
  'logout',
  'register',
  'task_created',
  'task_updated',
  'task_status_changed',
  'task_deleted',
  'comment_added',
  'search_performed',
  'filter_applied',
] as const;

export type AllowedEventName = (typeof ALLOWED_EVENT_NAMES)[number];

export type EventDocument = HydratedDocument<Event>;

@Schema({
  collection: 'events',
  timestamps: false,
  versionKey: false,
})
export class Event {
  @Prop({ type: String, required: true })
  eventId: string;

  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, default: null })
  userId: string | null;

  @Prop({ type: String, required: true })
  anonymousId: string;

  @Prop({ type: String, required: true })
  sessionId: string;

  @Prop({ type: String, required: true })
  url: string;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  properties: Record<string, unknown>;

  @Prop({ type: Date, required: true })
  clientTs: Date;

  @Prop({ type: Date, required: true })
  receivedAt: Date;

  @Prop({ type: String, default: '' })
  userAgent: string;
}

export const EventSchema = SchemaFactory.createForClass(Event);

EventSchema.index({ eventId: 1 }, { unique: true });
EventSchema.index({ name: 1, receivedAt: -1 });
EventSchema.index({ userId: 1, receivedAt: -1 });
EventSchema.index({ receivedAt: 1 }, { expireAfterSeconds: 7776000 });

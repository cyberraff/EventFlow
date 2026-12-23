/**
 * Events module data models.
 * Event and TicketType collections per spec section 7.
 * Models only handle data access — no business logic.
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import type { EventStatus, RefundPolicyType } from '@eventflow/shared';

// ---------------------------------------------------------------------------
// Event schema
// ---------------------------------------------------------------------------

export interface EventDocument extends Document {
  organizerId: Types.ObjectId;
  title: string;
  slug: string;
  description: string;
  category: string;
  coverImage?: string;
  venue: {
    name: string;
    address: string;
    city: string;
    geo?: { type: 'Point'; coordinates: [number, number] };
  };
  startsAt: Date;
  endsAt: Date;
  timezone: string;
  status: EventStatus;
  refundPolicy: {
    type: RefundPolicyType;
    daysBeforeEvent?: number;
  };
  staffIds: Types.ObjectId[];
  reviewNote?: string;
  publishedAt?: Date;
  cancelledAt?: Date;
}

const venueSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    geo: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: { type: [Number], required: true },
    },
  },
  { _id: false },
);

const refundPolicySchema = new Schema(
  {
    type: {
      type: String,
      enum: ['none', 'full_until', 'organizer_discretion'],
      required: true,
    },
    daysBeforeEvent: { type: Number, min: 0 },
  },
  { _id: false },
);

const eventSchema = new Schema<EventDocument>(
  {
    organizerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    coverImage: { type: String, trim: true },
    venue: { type: venueSchema, required: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    timezone: { type: String, default: 'Africa/Lagos' },
    status: {
      type: String,
      enum: ['draft', 'pending_review', 'published', 'ended', 'cancelled', 'suspended'],
      default: 'draft',
      index: true,
    },
    refundPolicy: { type: refundPolicySchema, required: true },
    staffIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    reviewNote: { type: String, trim: true },
    publishedAt: { type: Date },
    cancelledAt: { type: Date },
  },
  { timestamps: true },
);

// Indexes per spec section 7:
eventSchema.index({ status: 1, startsAt: 1 });
eventSchema.index({ 'venue.city': 1, startsAt: 1 });
eventSchema.index({ category: 1, startsAt: 1 });
eventSchema.index({ title: 'text', description: 'text' }); // text search

export const EventModel: Model<EventDocument> =
  mongoose.models.Event || mongoose.model<EventDocument>('Event', eventSchema);

// ---------------------------------------------------------------------------
// TicketType schema
// ---------------------------------------------------------------------------

export interface TicketTypeDocument extends Document {
  eventId: Types.ObjectId;
  name: string;
  description: string;
  priceKobo: number;
  capacity: number;
  sold: number;
  reserved: number;
  maxPerOrder: number;
  saleStartsAt: Date;
  saleEndsAt: Date;
  isHidden: boolean;
}

const ticketTypeSchema = new Schema<TicketTypeDocument>(
  {
    eventId: {
      type: Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
    },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    priceKobo: { type: Number, required: true, min: 0 },
    capacity: { type: Number, required: true, min: 0 },
    sold: { type: Number, default: 0, min: 0 },
    reserved: { type: Number, default: 0, min: 0 },
    maxPerOrder: { type: Number, default: 10, min: 1 },
    saleStartsAt: { type: Date, required: true },
    saleEndsAt: { type: Date, required: true },
    isHidden: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Invariant: sold + reserved <= capacity (enforced at application level in inventory module)
ticketTypeSchema.index({ eventId: 1 });

export const TicketTypeModel: Model<TicketTypeDocument> =
  mongoose.models.TicketType || mongoose.model<TicketTypeDocument>('TicketType', ticketTypeSchema);

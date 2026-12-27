/**
 * Tickets module data models.
 * Ticket collection per spec section 7.
 * Models only handle data access — no business logic.
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import type { TicketStatus } from '@eventflow/shared';

// ---------------------------------------------------------------------------
// Ticket schema
// ---------------------------------------------------------------------------

export interface TicketDocument extends Document {
  orderId: Types.ObjectId;
  eventId: Types.ObjectId;
  ticketTypeId: Types.ObjectId;
  ownerId: Types.ObjectId;
  code: string;
  status: TicketStatus;
  usedAt?: Date;
  usedBy?: Types.ObjectId;
  holderName?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ticketSchema = new Schema<TicketDocument>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    ticketTypeId: { type: Schema.Types.ObjectId, ref: 'TicketType', required: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    code: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['valid', 'used', 'cancelled', 'refunded'],
      default: 'valid',
    },
    usedAt: { type: Date },
    usedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    holderName: { type: String, trim: true },
  },
  { timestamps: true },
);

// Indexes per spec section 7:
ticketSchema.index({ eventId: 1, status: 1 });
ticketSchema.index({ orderId: 1 });

export const TicketModel: Model<TicketDocument> =
  mongoose.models.Ticket || mongoose.model<TicketDocument>('Ticket', ticketSchema);

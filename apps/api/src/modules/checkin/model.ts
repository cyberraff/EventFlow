/**
 * Check-in module data models.
 * CheckinLog collection per spec section 7.
 * Models only handle data access — no business logic.
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import type { CheckinResult } from '@eventflow/shared';

// ---------------------------------------------------------------------------
// CheckinLog schema
// ---------------------------------------------------------------------------

export interface CheckinLogDocument extends Document {
  eventId: Types.ObjectId;
  ticketId?: Types.ObjectId;
  scannedBy: Types.ObjectId;
  result: CheckinResult;
  scannedAt: Date;
}

const checkinLogSchema = new Schema<CheckinLogDocument>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    ticketId: { type: Schema.Types.ObjectId, ref: 'Ticket' },
    scannedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    result: {
      type: String,
      enum: ['success', 'already_used', 'invalid', 'wrong_event', 'cancelled'],
      required: true,
      index: true,
    },
    scannedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export const CheckinLogModel: Model<CheckinLogDocument> =
  mongoose.models.CheckinLog || mongoose.model<CheckinLogDocument>('CheckinLog', checkinLogSchema);

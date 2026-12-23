/**
 * Refunds module data models.
 * Refund collection per spec section 7.
 * Models only handle data access — no business logic.
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import type { RefundStatus } from '@eventflow/shared';

// ---------------------------------------------------------------------------
// Refund schema
// ---------------------------------------------------------------------------

export interface RefundDocument extends Document {
  orderId: Types.ObjectId;
  eventId: Types.ObjectId;
  ticketIds: Types.ObjectId[];
  amountKobo: number;
  reason: string;
  requestedBy: Types.ObjectId;
  status: RefundStatus;
  decidedBy?: Types.ObjectId;
  decidedAt?: Date;
  providerRefundId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const refundSchema = new Schema<RefundDocument>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    ticketIds: [{ type: Schema.Types.ObjectId, ref: 'Ticket' }],
    amountKobo: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true, trim: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['requested', 'approved', 'rejected', 'processing', 'completed', 'failed'],
      default: 'requested',
      index: true,
    },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    decidedAt: { type: Date },
    providerRefundId: { type: String, trim: true },
  },
  { timestamps: true },
);

// Indexes per spec section 7:
refundSchema.index({ eventId: 1, status: 1 });
refundSchema.index({ orderId: 1 });
refundSchema.index({ requestedBy: 1 });

export const RefundModel: Model<RefundDocument> =
  mongoose.models.Refund || mongoose.model<RefundDocument>('Refund', refundSchema);

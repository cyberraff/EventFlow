/**
 * Payments module data models.
 * Payment and webhookEvent collections per spec section 7.
 * Models only handle data access — no business logic.
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import type { PaymentStatus, WebhookStatus } from '@eventflow/shared';

// ---------------------------------------------------------------------------
// Payment schema
// ---------------------------------------------------------------------------

export interface PaymentDocument extends Document {
  orderId: Types.ObjectId;
  provider: 'paystack';
  reference: string;
  amountKobo: number;
  status: PaymentStatus;
  rawVerifyResponse?: Record<string, unknown>;
  paidAt?: Date;
}

const paymentSchema = new Schema<PaymentDocument>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    provider: { type: String, enum: ['paystack'], required: true },
    reference: { type: String, required: true, unique: true, index: true },
    amountKobo: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['initialized', 'success', 'failed'],
      default: 'initialized',
      index: true,
    },
    rawVerifyResponse: { type: Schema.Types.Mixed },
    paidAt: { type: Date },
  },
  { timestamps: true },
);

export const PaymentModel: Model<PaymentDocument> =
  mongoose.models.Payment || mongoose.model<PaymentDocument>('Payment', paymentSchema);

// ---------------------------------------------------------------------------
// WebhookEvent schema (idempotency per spec section 8.2)
// ---------------------------------------------------------------------------

export interface WebhookEventDocument extends Document {
  provider: string;
  eventId?: string;
  compositeKey?: string;
  type: string;
  payload: Record<string, unknown>;
  processedAt?: Date;
  status: WebhookStatus;
}

const webhookEventSchema = new Schema<WebhookEventDocument>(
  {
    provider: { type: String, required: true, index: true },
    eventId: { type: String, index: true },
    compositeKey: { type: String, unique: true, sparse: true, index: true },
    type: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    processedAt: { type: Date },
    status: {
      type: String,
      enum: ['pending', 'processed', 'failed'],
      default: 'pending',
      index: true,
    },
  },
  { timestamps: true },
);

export const WebhookEventModel: Model<WebhookEventDocument> =
  mongoose.models.WebhookEvent ||
  mongoose.model<WebhookEventDocument>('WebhookEvent', webhookEventSchema);

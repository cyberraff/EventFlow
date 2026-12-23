/**
 * Orders module data models.
 * Order collection per spec section 7.
 * Inventory (sold/reserved) lives on TicketType (events module).
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import type { OrderStatus } from '@eventflow/shared';

// ---------------------------------------------------------------------------
// Order schema
// ---------------------------------------------------------------------------

export interface OrderItem {
  ticketTypeId: Types.ObjectId;
  name: string;
  unitPriceKobo: number;
  quantity: number;
}

export interface OrderDocument extends Document {
  orderNumber: string;
  userId: Types.ObjectId;
  eventId: Types.ObjectId;
  items: OrderItem[];
  subtotalKobo: number;
  platformFeeKobo: number;
  totalKobo: number;
  status: OrderStatus;
  reservationExpiresAt: Date;
  paystackReference?: string;
  paidAt?: Date;
  buyerEmail: string;
  createdAt: Date;
}

const orderItemSchema = new Schema<OrderItem>(
  {
    ticketTypeId: { type: Schema.Types.ObjectId, ref: 'TicketType', required: true },
    name: { type: String, required: true, trim: true },
    unitPriceKobo: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const orderSchema = new Schema<OrderDocument>(
  {
    orderNumber: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    items: [orderItemSchema],
    subtotalKobo: { type: Number, required: true, min: 0 },
    platformFeeKobo: { type: Number, required: true, min: 0 },
    totalKobo: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['pending', 'paid', 'partially_refunded', 'refunded', 'expired', 'failed'],
      default: 'pending',
      index: true,
    },
    reservationExpiresAt: { type: Date, required: true },
    paystackReference: { type: String, unique: true, sparse: true },
    paidAt: { type: Date },
    buyerEmail: { type: String, required: true, lowercase: true, trim: true },
  },
  { timestamps: true },
);

// Indexes per spec section 7:
orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ eventId: 1, status: 1 });
orderSchema.index({ status: 1, reservationExpiresAt: 1 }); // for expiry sweep

export const OrderModel: Model<OrderDocument> =
  mongoose.models.Order || mongoose.model<OrderDocument>('Order', orderSchema);

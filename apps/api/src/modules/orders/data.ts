/**
 * Orders data access layer.
 * Order CRUD and inventory reservation/release operations.
 * Inventory reservation uses atomic conditional updates on TicketType
 * (spec section 8.1) to prevent overselling under concurrency.
 */

import { OrderModel, type OrderDocument, type OrderItem } from './model';
import { TicketTypeModel } from '../events/model';
import { Types, type ClientSession } from 'mongoose';
import { RESERVATION_WINDOW_MINUTES } from '@eventflow/shared';

// ---------------------------------------------------------------------------
// Order CRUD
// ---------------------------------------------------------------------------

export async function createOrder(
  data: Partial<OrderDocument>,
  session?: ClientSession,
): Promise<OrderDocument> {
  if (session) {
    const [order] = await OrderModel.create([data], { session });
    return order;
  }
  return OrderModel.create(data);
}

export async function getOrderById(
  id: string,
  session?: ClientSession,
): Promise<OrderDocument | null> {
  const query = OrderModel.findById(id);
  if (session) query.session(session);
  return query;
}

export async function getOrderByOrderNumber(orderNumber: string): Promise<OrderDocument | null> {
  return OrderModel.findOne({ orderNumber });
}

export async function getOrderByPaystackReference(
  reference: string,
): Promise<OrderDocument | null> {
  return OrderModel.findOne({ paystackReference: reference });
}

export async function updateOrder(
  id: string,
  updates: Partial<OrderDocument>,
): Promise<OrderDocument | null> {
  return OrderModel.findByIdAndUpdate(id, { $set: updates }, { new: true, runValidators: true });
}

export async function listOrders(
  filter: Record<string, unknown>,
  page: number,
  limit: number,
): Promise<{ orders: OrderDocument[]; total: number }> {
  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    OrderModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    OrderModel.countDocuments(filter),
  ]);
  return { orders, total };
}

export function generateOrderNumber(): string {
  const prefix = 'EF';
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `${prefix}-${ts}-${rand}`;
}

export function getReservationExpiry(): Date {
  const expiry = new Date();
  expiry.setMinutes(expiry.getMinutes() + RESERVATION_WINDOW_MINUTES);
  return expiry;
}

// ---------------------------------------------------------------------------
// Inventory reservation (atomic conditional update)
// ---------------------------------------------------------------------------

export async function reserveTicketTypeInventory(
  ticketTypeId: string,
  qty: number,
  session?: ClientSession,
): Promise<boolean> {
  const result = await TicketTypeModel.findOneAndUpdate(
    {
      _id: new Types.ObjectId(ticketTypeId),
      $expr: { $lte: [{ $add: ['$sold', '$reserved', qty] }, '$capacity'] },
    },
    { $inc: { reserved: qty } },
    { session },
  );
  return result !== null;
}

export async function releaseTicketTypeInventory(
  ticketTypeId: string,
  qty: number,
  session?: ClientSession,
): Promise<void> {
  await TicketTypeModel.updateOne(
    { _id: new Types.ObjectId(ticketTypeId) },
    { $inc: { reserved: -qty } },
    { session },
  );
}

export async function confirmTicketTypeInventory(
  ticketTypeId: string,
  qty: number,
  session?: ClientSession,
): Promise<void> {
  await TicketTypeModel.updateOne(
    { _id: new Types.ObjectId(ticketTypeId) },
    { $inc: { reserved: -qty, sold: qty } },
    { session },
  );
}

export type { OrderItem };

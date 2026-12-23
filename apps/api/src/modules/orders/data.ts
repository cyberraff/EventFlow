/**
 * Orders data access layer.
 * Order CRUD and inventory reservation/release operations.
 * Inventory reservation uses atomic conditional updates on TicketType
 * (spec section 8.1) to prevent overselling under concurrency.
 */

import { OrderModel, type OrderDocument, type OrderItem } from './model';
import { TicketTypeModel } from '../events/model';
import { Types } from 'mongoose';
import mongoose, { ClientSession } from 'mongoose';
import { logger } from '../../config/logger';

// ---------------------------------------------------------------------------
// Order CRUD
// ---------------------------------------------------------------------------

export async function createOrder(data: Partial<OrderDocument>): Promise<OrderDocument> {
  const order = await OrderModel.create(data);
  return order;
}

export async function getOrderById(id: string): Promise<OrderDocument | null> {
  return OrderModel.findById(id);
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
  expiry.setMinutes(expiry.getMinutes() + 15);
  return expiry;
}

// ---------------------------------------------------------------------------
// Inventory reservation (atomic conditional update)
// ---------------------------------------------------------------------------

export async function reserveTicketTypeInventory(
  ticketTypeId: string,
  qty: number,
): Promise<boolean> {
  const result = await TicketTypeModel.findOneAndUpdate(
    {
      _id: new Types.ObjectId(ticketTypeId),
      $expr: { $lte: [{ $add: ['$sold', '$reserved', qty] }, '$capacity'] },
    },
    { $inc: { reserved: qty } },
  );
  return result !== null;
}

export async function releaseTicketTypeInventory(ticketTypeId: string, qty: number): Promise<void> {
  await TicketTypeModel.updateOne(
    { _id: new Types.ObjectId(ticketTypeId) },
    { $inc: { reserved: -qty } },
  );
}

export async function confirmTicketTypeInventory(ticketTypeId: string, qty: number): Promise<void> {
  await TicketTypeModel.updateOne(
    { _id: new Types.ObjectId(ticketTypeId) },
    { $inc: { reserved: -qty, sold: qty } },
  );
}

export async function confirmOrderPayment(
  orderId: string,
  paystackReference: string,
): Promise<OrderDocument> {
  const order = await OrderModel.findById(orderId);
  if (!order) {
    throw new Error('Order not found');
  }

  if (order.status !== 'pending') {
    throw new Error(`Cannot confirm order in ${order.status} status`);
  }

  const session: ClientSession = await mongoose.startSession();
  session.startTransaction();

  try {
    for (const item of order.items) {
      await confirmTicketTypeInventory(item.ticketTypeId.toString(), item.quantity);
    }

    order.status = 'paid';
    order.paystackReference = paystackReference;
    order.paidAt = new Date();
    await order.save({ session });

    await session.commitTransaction();

    logger.info({ orderId, orderNumber: order.orderNumber, paystackReference }, 'Order paid');
    return order;
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
}

export async function cancelPendingOrder(orderId: string): Promise<OrderDocument> {
  const order = await OrderModel.findById(orderId);
  if (!order) {
    throw new Error('Order not found');
  }

  if (order.status !== 'pending') {
    throw new Error(`Cannot cancel order in ${order.status} status`);
  }

  for (const item of order.items) {
    await releaseTicketTypeInventory(item.ticketTypeId.toString(), item.quantity);
  }

  order.status = 'expired';
  await order.save();

  return order;
}

export type { OrderItem };

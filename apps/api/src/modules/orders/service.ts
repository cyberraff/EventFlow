/**
 * Orders service — business logic layer.
 * No HTTP (req/res).
 *
 * Core flows (spec section 8.1):
 * 1. Reserve: create pending order + increment reserved (atomic conditional update)
 * 2. Pay success: in a transaction, move reserved → sold, mark order paid
 * 3. Expire/fail: release reserved, mark order expired (idempotent)
 *
 * Fee model (spec section 18, assumption 2):
 * - Buyer pays ticket price only (totalKobo = subtotalKobo)
 * - Platform fee deducted from organizer earnings (default 5% + flat ₦1.00)
 */

import mongoose, { ClientSession } from 'mongoose';
import { OrderModel } from './model';
import {
  createOrder,
  listOrders,
  generateOrderNumber,
  getReservationExpiry,
  reserveTicketTypeInventory,
  releaseTicketTypeInventory,
  confirmTicketTypeInventory,
  type OrderItem,
} from './data';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';
import type { OrderDocument } from './model';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class OrderError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400,
  ) {
    super(message);
    this.name = 'OrderError';
  }
}

// ---------------------------------------------------------------------------
// Fee calculation
// ---------------------------------------------------------------------------

export interface FeeBreakdown {
  subtotalKobo: number;
  platformFeeKobo: number;
  totalKobo: number;
}

/**
 * Calculate fee breakdown for an order.
 * Buyer pays subtotal only; platform fee is deducted from organizer earnings.
 */
export function calculateFees(items: OrderItem[]): FeeBreakdown {
  const { PLATFORM_FEE_PERCENT, PLATFORM_FEE_FLAT_KOBO } = getEnv();

  const subtotalKobo = items.reduce((sum, item) => sum + item.unitPriceKobo * item.quantity, 0);

  const platformFeeKobo =
    Math.round((subtotalKobo * PLATFORM_FEE_PERCENT) / 100) + PLATFORM_FEE_FLAT_KOBO;

  // Buyer pays ticket price only (total = subtotal)
  const totalKobo = subtotalKobo;

  return { subtotalKobo, platformFeeKobo, totalKobo };
}

// ---------------------------------------------------------------------------
// Create order + reserve inventory (atomic)
// ---------------------------------------------------------------------------

export async function createPendingOrder(input: {
  userId: string;
  eventId: string;
  items: { ticketTypeId: string; name: string; unitPriceKobo: number; quantity: number }[];
  buyerEmail: string;
}): Promise<OrderDocument> {
  const { userId, eventId, items, buyerEmail } = input;

  const session: ClientSession = await mongoose.startSession();
  session.startTransaction();

  let transactionAborted = false;

  try {
    // Calculate fees
    const orderItems: OrderItem[] = items.map((item) => ({
      ticketTypeId: new mongoose.Types.ObjectId(item.ticketTypeId),
      name: item.name,
      unitPriceKobo: item.unitPriceKobo,
      quantity: item.quantity,
    }));

    const { subtotalKobo, platformFeeKobo, totalKobo } = calculateFees(orderItems);

    // Reserve inventory for each ticket type
    // Multi-ticket-type orders use this transaction so either all succeed or none
    for (const item of orderItems) {
      const reserved = await reserveTicketTypeInventory(
        item.ticketTypeId.toString(),
        item.quantity,
      );
      if (!reserved) {
        if (!transactionAborted) {
          try {
            await session.abortTransaction();
          } catch {
            // Transaction may have already been aborted by MongoDB
          }
          transactionAborted = true;
        }
        throw new OrderError('insufficient_inventory', `Not enough stock for ${item.name}`, 409);
      }
    }

    // Create pending order
    const orderNumber = generateOrderNumber();
    const reservationExpiresAt = getReservationExpiry();

    const order = await createOrder({
      orderNumber,
      userId: new mongoose.Types.ObjectId(userId),
      eventId: new mongoose.Types.ObjectId(eventId),
      items: orderItems,
      subtotalKobo,
      platformFeeKobo,
      totalKobo,
      status: 'pending',
      reservationExpiresAt,
      buyerEmail: buyerEmail.toLowerCase(),
    });

    await session.commitTransaction();

    logger.info(
      {
        orderId: order._id,
        orderNumber,
        userId,
        eventId,
        totalKobo,
        reservationExpiresAt,
      },
      'Order created with inventory reserved',
    );

    return order;
  } catch (err) {
    try {
      await session.abortTransaction();
    } catch {
      // Transaction may have already been aborted inside the reservation loop
    }
    if (err instanceof OrderError) throw err;
    logger.error({ err }, 'Failed to create pending order');
    throw new OrderError('order_creation_failed', 'Failed to create order', 500);
  } finally {
    session.endSession();
  }
}

// ---------------------------------------------------------------------------
// Confirm payment: move reserved → sold, mark order paid
// ---------------------------------------------------------------------------

export async function confirmOrderPayment(
  orderId: string,
  paystackReference: string,
): Promise<OrderDocument> {
  const session: ClientSession = await mongoose.startSession();
  session.startTransaction();

  try {
    const order = await OrderModel.findById(orderId).session(session);
    if (!order) {
      await session.abortTransaction();
      throw new OrderError('order_not_found', 'Order not found', 404);
    }

    // Idempotent: skip if already paid
    if (order.status === 'paid') {
      await session.commitTransaction();
      logger.info({ orderId, orderNumber: order.orderNumber }, 'Order already paid, skipping');
      return order;
    }

    if (order.status !== 'pending') {
      await session.abortTransaction();
      throw new OrderError(
        'invalid_order_status',
        `Cannot pay order in ${order.status} status`,
        400,
      );
    }

    // Confirm inventory: move reserved → sold for each item
    for (const item of order.items) {
      await confirmTicketTypeInventory(item.ticketTypeId.toString(), item.quantity);
    }

    // Mark order as paid
    order.status = 'paid';
    order.paystackReference = paystackReference;
    order.paidAt = new Date();
    await order.save({ session });

    await session.commitTransaction();

    logger.info(
      { orderId, orderNumber: order.orderNumber, paystackReference },
      'Order payment confirmed',
    );

    return order;
  } catch (err) {
    await session.abortTransaction();
    if (err instanceof OrderError) throw err;
    logger.error({ err }, 'Failed to confirm order payment');
    throw new OrderError('payment_confirmation_failed', 'Failed to confirm payment', 500);
  } finally {
    session.endSession();
  }
}

// ---------------------------------------------------------------------------
// Cancel pending order: release inventory, mark expired
// ---------------------------------------------------------------------------

export async function cancelPendingOrder(orderId: string, userId: string): Promise<OrderDocument> {
  const order = await OrderModel.findById(orderId);
  if (!order) {
    throw new OrderError('order_not_found', 'Order not found', 404);
  }

  if (order.userId.toString() !== userId) {
    throw new OrderError('forbidden', 'You do not own this order', 403);
  }

  if (order.status !== 'pending') {
    throw new OrderError(
      'invalid_order_status',
      `Cannot cancel order in ${order.status} status`,
      400,
    );
  }

  // Release reserved inventory (idempotent)
  for (const item of order.items) {
    await releaseTicketTypeInventory(item.ticketTypeId.toString(), item.quantity);
  }

  order.status = 'expired';
  await order.save();

  logger.info(
    { orderId, orderNumber: order.orderNumber, userId },
    'Pending order cancelled, inventory released',
  );

  return order;
}

// ---------------------------------------------------------------------------
// Expire order (BullMQ job): release reservation if still pending
// Idempotent: only release if order is still pending
// ---------------------------------------------------------------------------

export async function expireOrder(orderId: string): Promise<void> {
  const order = await OrderModel.findById(orderId);
  if (!order) {
    logger.warn({ orderId }, 'Order not found for expiry');
    return;
  }

  // Only release if still pending (idempotent guard)
  if (order.status !== 'pending') {
    logger.debug({ orderId, status: order.status }, 'Order not pending, skipping expiry');
    return;
  }

  // Release reserved inventory
  for (const item of order.items) {
    await releaseTicketTypeInventory(item.ticketTypeId.toString(), item.quantity);
  }

  order.status = 'expired';
  await order.save();

  logger.info({ orderId, orderNumber: order.orderNumber }, 'Order expired, inventory released');
}

// ---------------------------------------------------------------------------
// Get orders for a user
// ---------------------------------------------------------------------------

export async function listUserOrders(
  userId: string,
  page: number,
  limit: number,
): Promise<{ orders: OrderDocument[]; total: number }> {
  return listOrders({ userId: new mongoose.Types.ObjectId(userId) }, page, limit);
}

// ---------------------------------------------------------------------------
// Get orders for an event (organizer/admin)
// ---------------------------------------------------------------------------

export async function listEventOrders(
  eventId: string,
  page: number,
  limit: number,
): Promise<{ orders: OrderDocument[]; total: number }> {
  return listOrders({ eventId: new mongoose.Types.ObjectId(eventId) }, page, limit);
}

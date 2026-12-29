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
import { getEventById, getTicketTypeById } from '../events/data';
import { scheduleOrderExpiry } from '../notifications/service';
import { RESERVATION_WINDOW_MINUTES } from '@eventflow/shared';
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

  // Free orders carry no platform fee
  const platformFeeKobo =
    subtotalKobo === 0
      ? 0
      : Math.round((subtotalKobo * PLATFORM_FEE_PERCENT) / 100) + PLATFORM_FEE_FLAT_KOBO;

  // Buyer pays ticket price only (total = subtotal)
  const totalKobo = subtotalKobo;

  return { subtotalKobo, platformFeeKobo, totalKobo };
}

// ---------------------------------------------------------------------------
// Create order + reserve inventory (atomic)
// ---------------------------------------------------------------------------

function isTransientTransactionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const mongoErr = err as {
    code?: number;
    hasErrorLabel?: (label: string) => boolean;
    errorLabels?: string[];
  };
  if (mongoErr.code === 112) return true; // WriteConflict
  if (typeof mongoErr.hasErrorLabel === 'function') {
    return mongoErr.hasErrorLabel('TransientTransactionError');
  }
  return Array.isArray(mongoErr.errorLabels)
    ? mongoErr.errorLabels.includes('TransientTransactionError')
    : false;
}

const MAX_TX_RETRIES = 8;

// Create pending order with atomic inventory reservation + retry on WriteConflict
export async function createPendingOrder(input: {
  userId: string;
  eventId: string;
  items: { ticketTypeId: string; quantity: number }[];
  buyerEmail: string;
}): Promise<OrderDocument> {
  const { userId, eventId, items, buyerEmail } = input;

  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    throw new OrderError('invalid_event_id', 'Invalid event ID', 400);
  }

  // Verify event exists and is published
  const event = await getEventById(eventId);
  if (!event) {
    throw new OrderError('event_not_found', 'Event not found', 404);
  }
  if (event.status !== 'published') {
    throw new OrderError(
      'event_not_published',
      'Tickets can only be ordered for published events',
      400,
    );
  }

  // Merge duplicate ticketTypeId entries so maxPerOrder cannot be bypassed
  const quantityByTicketType = new Map<string, number>();
  for (const item of items) {
    if (!mongoose.Types.ObjectId.isValid(item.ticketTypeId)) {
      throw new OrderError('invalid_ticket_type_id', 'Invalid ticket type ID', 400);
    }
    quantityByTicketType.set(
      item.ticketTypeId,
      (quantityByTicketType.get(item.ticketTypeId) ?? 0) + item.quantity,
    );
  }

  // Load authoritative ticket type pricing, ownership, visibility, sale window & limits from DB
  const now = new Date();
  const orderItems: OrderItem[] = [];
  for (const [ticketTypeId, quantity] of quantityByTicketType.entries()) {
    const ticketType = await getTicketTypeById(ticketTypeId);
    if (!ticketType) {
      throw new OrderError('ticket_type_not_found', 'Ticket type not found', 404);
    }
    if (ticketType.eventId.toString() !== eventId) {
      throw new OrderError(
        'ticket_type_wrong_event',
        `Ticket type ${ticketType.name} does not belong to this event`,
        400,
      );
    }
    if (ticketType.isHidden) {
      throw new OrderError(
        'ticket_type_unavailable',
        `Ticket type ${ticketType.name} is not available`,
        400,
      );
    }
    if (now < new Date(ticketType.saleStartsAt) || now > new Date(ticketType.saleEndsAt)) {
      throw new OrderError(
        'ticket_sale_closed',
        `Ticket sales are not currently open for ${ticketType.name}`,
        400,
      );
    }
    if (quantity > ticketType.maxPerOrder) {
      throw new OrderError(
        'max_per_order_exceeded',
        `Maximum ${ticketType.maxPerOrder} ticket(s) allowed per order for ${ticketType.name}`,
        400,
      );
    }

    orderItems.push({
      ticketTypeId: new mongoose.Types.ObjectId(ticketTypeId),
      name: ticketType.name,
      unitPriceKobo: ticketType.priceKobo,
      quantity,
    });
  }

  let createdOrder: OrderDocument | null = null;
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_TX_RETRIES; attempt++) {
    const session: ClientSession = await mongoose.startSession();
    session.startTransaction();

    let transactionAborted = false;

    try {
      // Calculate fees from server-trusted ticket prices
      const { subtotalKobo, platformFeeKobo, totalKobo } = calculateFees(orderItems);

      // Reserve inventory for each ticket type
      // Multi-ticket-type orders use this transaction so either all succeed or none
      for (const item of orderItems) {
        const reserved = await reserveTicketTypeInventory(
          item.ticketTypeId.toString(),
          item.quantity,
          session,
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

      createdOrder = await createOrder(
        {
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
        },
        session,
      );

      await session.commitTransaction();

      logger.info(
        {
          orderId: createdOrder._id,
          orderNumber,
          userId,
          eventId,
          totalKobo,
          reservationExpiresAt,
        },
        'Order created with inventory reserved',
      );
      break;
    } catch (err) {
      lastError = err;
      try {
        await session.abortTransaction();
      } catch {
        // Transaction may have already been aborted inside the reservation loop
      }
      if (err instanceof OrderError) throw err;
      if (isTransientTransactionError(err) && attempt < MAX_TX_RETRIES) {
        const backoffMs = 10 * attempt + Math.floor(Math.random() * 25);
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        continue;
      }
      logger.error({ err, attempt }, 'Failed to create pending order');
      throw new OrderError('order_creation_failed', 'Failed to create order', 500);
    } finally {
      session.endSession();
    }
  }

  if (!createdOrder) {
    logger.error({ err: lastError }, 'Failed to create pending order after retries');
    throw new OrderError('order_creation_failed', 'Failed to create order', 500);
  }

  // Schedule expiry job (10 min delay) to release reservation if unpaid.
  // Non-blocking: periodic expiry sweep handles missed jobs if Redis is down.
  const delayMs = RESERVATION_WINDOW_MINUTES * 60 * 1000;
  try {
    await scheduleOrderExpiry(createdOrder._id.toString(), delayMs);
  } catch (err) {
    logger.error({ err, orderId: createdOrder._id }, 'Failed to schedule order expiry job');
  }

  return createdOrder;
}

// ---------------------------------------------------------------------------
// Confirm payment: move reserved → sold, mark order paid
// ---------------------------------------------------------------------------

export async function confirmOrderPayment(
  orderId: string,
  paystackReference: string,
  existingSession?: ClientSession,
): Promise<OrderDocument> {
  const session = existingSession ?? (await mongoose.startSession());
  const ownsSession = !existingSession;

  if (ownsSession) {
    session.startTransaction();
  }

  try {
    const order = await OrderModel.findById(orderId).session(session);
    if (!order) {
      throw new OrderError('order_not_found', 'Order not found', 404);
    }

    // Idempotent: skip if already paid
    if (order.status === 'paid') {
      if (ownsSession) await session.commitTransaction();
      logger.info({ orderId, orderNumber: order.orderNumber }, 'Order already paid, skipping');
      return order;
    }

    if (order.status !== 'pending') {
      throw new OrderError(
        'invalid_order_status',
        `Cannot pay order in ${order.status} status`,
        400,
      );
    }

    // Confirm inventory: move reserved → sold for each item
    for (const item of order.items) {
      await confirmTicketTypeInventory(item.ticketTypeId.toString(), item.quantity, session);
    }

    // Mark order as paid
    order.status = 'paid';
    order.paystackReference = paystackReference;
    order.paidAt = new Date();
    await order.save({ session });

    if (ownsSession) await session.commitTransaction();

    logger.info(
      { orderId, orderNumber: order.orderNumber, paystackReference },
      'Order payment confirmed',
    );

    return order;
  } catch (err) {
    if (ownsSession) {
      try {
        await session.abortTransaction();
      } catch {
        // Transaction may already be aborted
      }
    }
    if (err instanceof OrderError) throw err;
    logger.error({ err }, 'Failed to confirm order payment');
    throw new OrderError('payment_confirmation_failed', 'Failed to confirm payment', 500);
  } finally {
    if (ownsSession) session.endSession();
  }
}

// ---------------------------------------------------------------------------
// Cancel pending order: release inventory, mark expired
// ---------------------------------------------------------------------------

export async function cancelPendingOrder(orderId: string, userId: string): Promise<OrderDocument> {
  const existing = await OrderModel.findById(orderId);
  if (!existing) {
    throw new OrderError('order_not_found', 'Order not found', 404);
  }

  if (existing.userId.toString() !== userId) {
    throw new OrderError('forbidden', 'You do not own this order', 403);
  }

  if (existing.status !== 'pending') {
    throw new OrderError(
      'invalid_order_status',
      `Cannot cancel order in ${existing.status} status`,
      400,
    );
  }

  const session: ClientSession = await mongoose.startSession();
  session.startTransaction();

  try {
    // Atomically claim the order: only one caller can transition pending → expired
    const order = await OrderModel.findOneAndUpdate(
      { _id: orderId, status: 'pending' },
      { $set: { status: 'expired' } },
      { new: true, session },
    );

    if (!order) {
      await session.abortTransaction();
      throw new OrderError(
        'invalid_order_status',
        'Order is no longer pending and cannot be cancelled',
        400,
      );
    }

    // Release reserved inventory within the same transaction
    for (const item of order.items) {
      await releaseTicketTypeInventory(item.ticketTypeId.toString(), item.quantity, session);
    }

    await session.commitTransaction();

    logger.info(
      { orderId, orderNumber: order.orderNumber, userId },
      'Pending order cancelled, inventory released',
    );

    return order;
  } catch (err) {
    try {
      await session.abortTransaction();
    } catch {
      // Transaction may already be aborted
    }
    if (err instanceof OrderError) throw err;
    logger.error({ err, orderId }, 'Failed to cancel pending order');
    throw new OrderError('cancel_failed', 'Failed to cancel order', 500);
  } finally {
    session.endSession();
  }
}

// ---------------------------------------------------------------------------
// Expire order (BullMQ job): release reservation if still pending
// Idempotent: only release if order is still pending
// ---------------------------------------------------------------------------

export async function expireOrder(orderId: string): Promise<void> {
  const session: ClientSession = await mongoose.startSession();
  session.startTransaction();

  try {
    // Atomically claim the order: only one caller can transition pending → expired
    const order = await OrderModel.findOneAndUpdate(
      { _id: orderId, status: 'pending' },
      { $set: { status: 'expired' } },
      { new: true, session },
    );

    if (!order) {
      await session.abortTransaction();
      logger.debug({ orderId }, 'Order not pending or not found, skipping expiry');
      return;
    }

    // Release reserved inventory within the same transaction
    for (const item of order.items) {
      await releaseTicketTypeInventory(item.ticketTypeId.toString(), item.quantity, session);
    }

    await session.commitTransaction();

    logger.info({ orderId, orderNumber: order.orderNumber }, 'Order expired, inventory released');
  } catch (err) {
    try {
      await session.abortTransaction();
    } catch {
      // Transaction may already be aborted
    }
    logger.error({ err, orderId }, 'Failed to expire order');
    throw err;
  } finally {
    session.endSession();
  }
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

// ---------------------------------------------------------------------------
// List expired pending orders (for expiry sweep safety net)
// ---------------------------------------------------------------------------

export async function listExpiredOrders(): Promise<OrderDocument[]> {
  const now = new Date();
  return OrderModel.find({
    status: 'pending',
    reservationExpiresAt: { $lt: now },
  }).sort({ reservationExpiresAt: 1 });
}

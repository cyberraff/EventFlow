/**
 * Refunds service — business logic layer.
 * No HTTP (req/res).
 *
 * Core flows (spec sections 4.6, 8.5):
 * 1. Attendee submits refund request; organizer approves or rejects.
 * 2. Approval triggers Paystack refund and cancels affected tickets.
 * 3. Used tickets are not refundable.
 * 4. Event cancellation fans out one refund job per paid order.
 * 5. Refund policies: none / full_until (X days before event) / organizer_discretion.
 */

import mongoose, { ClientSession } from 'mongoose';
import {
  createRefund,
  listRefundsByEvent,
  listRefundsByUser,
  listPendingRefunds,
  listRefundsByOrder,
  getRefundById,
  type RefundDocument,
} from './data';
import { getOrderById } from '../orders/data';
import { cancelTicketsByIds, getTicketByOrderId } from '../tickets/data';
import { getEventById } from '../events/data';
import { sendRefundUpdateEmail } from '../notifications/service';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';
import { Types } from 'mongoose';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class RefundError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400,
  ) {
    super(message);
    this.name = 'RefundError';
  }
}

// ---------------------------------------------------------------------------
// Refund policy evaluation
// ---------------------------------------------------------------------------

export interface RefundPolicyEvaluation {
  refundable: boolean;
  reason?: string;
}

/**
 * Evaluate whether a refund is allowed under the event's refund policy.
 * Policies: none | full_until | organizer_discretion
 */
export function evaluateRefundPolicy(
  event: { refundPolicy: { type: string; daysBeforeEvent?: number }; startsAt: Date },
  now: Date = new Date(),
): RefundPolicyEvaluation {
  const { type, daysBeforeEvent } = event.refundPolicy;

  switch (type) {
    case 'none':
      return { refundable: false, reason: 'This event does not offer refunds' };

    case 'organizer_discretion':
      // Always refundable — organizer decides
      return { refundable: true };

    case 'full_until': {
      const daysBefore = daysBeforeEvent ?? 0;
      const eventStart = new Date(event.startsAt);
      const cutoff = new Date(eventStart.getTime() - daysBefore * 24 * 60 * 60 * 1000);
      if (now > cutoff) {
        return {
          refundable: false,
          reason: `Refunds are only available until ${daysBefore} day(s) before the event`,
        };
      }
      return { refundable: true };
    }

    default:
      return { refundable: false, reason: 'Unknown refund policy' };
  }
}

// ---------------------------------------------------------------------------
// Request refund (POST /orders/:id/refund-requests)
// ---------------------------------------------------------------------------

export async function requestRefund(input: {
  orderId: string;
  userId: string;
  ticketIds: string[];
  reason: string;
}): Promise<RefundDocument> {
  const { orderId, userId, ticketIds, reason } = input;

  const order = await getOrderById(orderId);
  if (!order) {
    throw new RefundError('order_not_found', 'Order not found', 404);
  }

  if (order.userId.toString() !== userId) {
    throw new RefundError('forbidden', 'You do not own this order', 403);
  }

  if (order.status !== 'paid') {
    throw new RefundError(
      'invalid_order_status',
      `Cannot refund order in ${order.status} status`,
      400,
    );
  }

  // Get event for refund policy check
  const event = await getEventById(order.eventId.toString());
  if (!event) {
    throw new RefundError('event_not_found', 'Event not found', 404);
  }

  // Evaluate refund policy
  const policyCheck = evaluateRefundPolicy(event);
  if (!policyCheck.refundable) {
    throw new RefundError('refund_not_allowed', policyCheck.reason!, 400);
  }

  // Validate every requested ticket belongs to this order and is refundable
  const uniqueTicketIds = Array.from(new Set(ticketIds));
  const orderTickets = await getTicketByOrderId(orderId);
  const ticketById = new Map(orderTickets.map((t) => [t._id.toString(), t]));

  // Reject tickets that already have an active/completed refund request
  const existingRefunds = await listRefundsByOrder(orderId);
  const alreadyRequested = new Set<string>();
  for (const existing of existingRefunds) {
    if (['requested', 'approved', 'processing', 'completed'].includes(existing.status)) {
      for (const id of existing.ticketIds) {
        alreadyRequested.add(id.toString());
      }
    }
  }

  for (const ticketId of uniqueTicketIds) {
    const ticket = ticketById.get(ticketId);
    if (!ticket) {
      throw new RefundError(
        'ticket_not_in_order',
        `Ticket ${ticketId} does not belong to this order`,
        400,
      );
    }
    if (ticket.status === 'used') {
      throw new RefundError(
        'ticket_used',
        `Ticket ${ticket.code} has already been used and is not refundable`,
        400,
      );
    }
    if (ticket.status === 'refunded') {
      throw new RefundError(
        'ticket_already_refunded',
        `Ticket ${ticket.code} has already been refunded`,
        400,
      );
    }
    if (ticket.status !== 'valid') {
      throw new RefundError(
        'ticket_not_refundable',
        `Ticket ${ticket.code} is not eligible for a refund`,
        400,
      );
    }
    if (alreadyRequested.has(ticketId)) {
      throw new RefundError(
        'refund_already_requested',
        `Ticket ${ticket.code} already has a refund request`,
        400,
      );
    }
  }

  // Use order subtotal as the refund basis for the selected tickets
  // For partial refunds, we prorate based on quantity
  const totalQuantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const refundedQuantity = uniqueTicketIds.length;

  const amountKoboFinal = Math.round((order.subtotalKobo * refundedQuantity) / totalQuantity);

  const refund = await createRefund({
    orderId: new Types.ObjectId(orderId),
    eventId: order.eventId,
    ticketIds: uniqueTicketIds.map((id) => new Types.ObjectId(id)),
    amountKobo: amountKoboFinal,
    reason,
    requestedBy: new Types.ObjectId(userId),
    status: 'requested',
  });

  logger.info(
    {
      refundId: refund._id,
      orderId,
      userId,
      amountKobo: amountKoboFinal,
      ticketCount: ticketIds.length,
    },
    'Refund requested',
  );

  return refund;
}

// ---------------------------------------------------------------------------
// Decide refund (POST /refund-requests/:id/decision)
// ---------------------------------------------------------------------------

export async function decideRefund(input: {
  refundId: string;
  decision: 'approve' | 'reject';
  decidedBy: string;
  reason?: string;
}): Promise<RefundDocument> {
  const { refundId, decision, decidedBy } = input;

  const refund = await getRefundById(refundId);
  if (!refund) {
    throw new RefundError('refund_not_found', 'Refund request not found', 404);
  }

  if (refund.status !== 'requested') {
    throw new RefundError('invalid_refund_status', `Refund is already ${refund.status}`, 400);
  }

  if (decision === 'reject') {
    refund.status = 'rejected';
    refund.decidedBy = new Types.ObjectId(decidedBy);
    refund.decidedAt = new Date();
    await refund.save();

    logger.info({ refundId, orderId: refund.orderId, decidedBy }, 'Refund rejected');
    return refund;
  }

  // Approve — process the Paystack refund first, outside any DB transaction
  refund.status = 'processing';
  refund.decidedBy = new Types.ObjectId(decidedBy);
  refund.decidedAt = new Date();
  await refund.save();

  // Get order and payment for Paystack refund
  const order = await getOrderById(refund.orderId.toString());
  if (!order) {
    refund.status = 'failed';
    await refund.save();
    throw new RefundError('order_not_found', 'Order not found', 404);
  }

  const payment = await getPaymentByReference(order.paystackReference!);
  if (!payment || payment.status !== 'success') {
    refund.status = 'failed';
    await refund.save();
    throw new RefundError('payment_not_found', 'No successful payment found for this order', 400);
  }

  // Call Paystack refund API (external call — must NOT run inside a DB transaction)
  const paystackSecretKey = getEnv().PAYSTACK_SECRET_KEY;
  const refundResult = await paystackRefund(
    paystackSecretKey,
    payment.reference,
    refund.amountKobo,
  );

  if (!refundResult.success) {
    // Mark refund as failed, don't cancel tickets
    refund.status = 'failed';
    await refund.save();

    logger.error(
      {
        refundId,
        orderId: refund.orderId,
        error: refundResult.error,
      },
      'Paystack refund failed',
    );
    throw new RefundError('refund_failed', refundResult.error || 'Paystack refund failed', 500);
  }

  // Complete the refund atomically in a transaction
  const session: ClientSession = await mongoose.startSession();
  session.startTransaction();

  try {
    // Only refund the tickets included in this request
    await cancelTicketsByIds(refund.ticketIds, session);

    // Update refund as completed
    refund.status = 'completed';
    refund.providerRefundId = refundResult.refundId;
    await refund.save({ session });

    // Recompute order status: refunded only when no valid tickets remain
    const remainingTickets = await getTicketByOrderId(order._id.toString(), session);
    const hasRemainingValid = remainingTickets.some((t) => t.status === 'valid');
    order.status = hasRemainingValid ? 'partially_refunded' : 'refunded';
    await order.save({ session });

    await session.commitTransaction();

    logger.info(
      {
        refundId,
        orderId: order._id,
        amountKobo: refund.amountKobo,
        providerRefundId: refundResult.refundId,
      },
      'Refund completed',
    );

    return refund;
  } catch (err) {
    try {
      await session.abortTransaction();
    } catch {
      // Transaction may already be aborted
    }
    if (err instanceof RefundError) throw err;
    logger.error({ err, refundId }, 'Refund decision failed');
    throw new RefundError('refund_decision_failed', 'Refund decision failed', 500);
  } finally {
    session.endSession();
  }
}

// ---------------------------------------------------------------------------
// Process refund via Paystack (called by refunds worker)
// ---------------------------------------------------------------------------

export async function processRefund(refundId: string): Promise<RefundDocument> {
  const refund = await getRefundById(refundId);
  if (!refund) {
    throw new RefundError('refund_not_found', 'Refund request not found', 404);
  }

  if (refund.status !== 'requested' && refund.status !== 'approved') {
    throw new RefundError('invalid_refund_status', `Refund is already ${refund.status}`, 400);
  }

  refund.status = 'processing';
  await refund.save();

  // Get order and payment for Paystack refund
  const order = await getOrderById(refund.orderId.toString());
  if (!order) {
    refund.status = 'failed';
    await refund.save();
    throw new RefundError('order_not_found', 'Order not found', 404);
  }

  const payment = await getPaymentByReference(order.paystackReference!);
  if (!payment || payment.status !== 'success') {
    refund.status = 'failed';
    await refund.save();
    throw new RefundError('payment_not_found', 'No successful payment found for this order', 400);
  }

  // Call Paystack refund API (external call — must NOT run inside a DB transaction)
  const paystackSecretKey = getEnv().PAYSTACK_SECRET_KEY;
  const refundResult = await paystackRefund(
    paystackSecretKey,
    payment.reference,
    refund.amountKobo,
  );

  if (!refundResult.success) {
    refund.status = 'failed';
    await refund.save();
    logger.error(
      { refundId, orderId: refund.orderId, error: refundResult.error },
      'Paystack refund failed',
    );
    throw new RefundError('refund_failed', refundResult.error || 'Paystack refund failed', 500);
  }

  // Complete the refund atomically in a transaction
  const session: ClientSession = await mongoose.startSession();
  session.startTransaction();

  try {
    // Cancel the tickets included in this refund
    await cancelTicketsByIds(refund.ticketIds, session);

    // Update refund as completed
    refund.status = 'completed';
    refund.providerRefundId = refundResult.refundId;
    await refund.save({ session });

    // Recompute order status
    const remainingTickets = await getTicketByOrderId(order._id.toString(), session);
    const hasRemainingValid = remainingTickets.some((t) => t.status === 'valid');
    order.status = hasRemainingValid ? 'partially_refunded' : 'refunded';
    await order.save({ session });

    await session.commitTransaction();

    logger.info(
      {
        refundId,
        orderId: order._id,
        amountKobo: refund.amountKobo,
        providerRefundId: refundResult.refundId,
      },
      'Refund processed by worker',
    );

    try {
      await sendRefundUpdateEmail({
        to: order.buyerEmail,
        refundId,
        refundStatus: refund.status,
        refundAmountKobo: refund.amountKobo,
      });
    } catch (emailErr) {
      logger.error({ err: emailErr, refundId }, 'Failed to enqueue refund update email');
    }

    return refund;
  } catch (err) {
    try {
      await session.abortTransaction();
    } catch {
      // Transaction may already be aborted
    }
    if (err instanceof RefundError) throw err;
    logger.error({ err, refundId }, 'Refund processing failed');
    throw new RefundError('refund_processing_failed', 'Refund processing failed', 500);
  } finally {
    session.endSession();
  }
}

// ---------------------------------------------------------------------------
// Cancel event fan-out — queue refunds for all paid orders
// ---------------------------------------------------------------------------

export async function cancelEventFanOut(
  eventId: string,
  cancelledBy: string,
): Promise<{ refundCount: number; refundIds: string[] }> {
  // Get all paid orders for this event
  const { orders: paidOrders } = await listOrdersByEvent(eventId, 1, 1000);
  const refundIds: string[] = [];

  for (const order of paidOrders) {
    if (order.status !== 'paid') continue;

    // Get tickets for this order
    const tickets = await getTicketByOrderId(order._id.toString());
    const validTicketIds = tickets.filter((t) => t.status === 'valid').map((t) => t._id.toString());

    if (validTicketIds.length === 0) continue;

    // Calculate prorated refund
    const totalQuantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
    const refundedQuantity = validTicketIds.length;

    const amountKobo = Math.round((order.subtotalKobo * refundedQuantity) / totalQuantity);

    const refund = await createRefund({
      orderId: order._id,
      eventId: new Types.ObjectId(eventId),
      ticketIds: validTicketIds.map((id) => new Types.ObjectId(id)),
      amountKobo,
      reason: 'Event cancelled by organizer',
      requestedBy: new Types.ObjectId(cancelledBy),
      status: 'requested',
    });

    refundIds.push(refund._id.toString());
  }

  logger.info(
    { eventId, cancelledBy, refundCount: refundIds.length },
    'Event cancellation refund fan-out',
  );

  return { refundCount: refundIds.length, refundIds };
}

// ---------------------------------------------------------------------------
// List refunds
// ---------------------------------------------------------------------------

export async function listEventRefunds(
  eventId: string,
  page: number,
  limit: number,
): Promise<{ refunds: RefundDocument[]; total: number }> {
  return listRefundsByEvent(eventId, page, limit);
}

export async function listUserRefunds(
  userId: string,
  page: number,
  limit: number,
): Promise<{ refunds: RefundDocument[]; total: number }> {
  return listRefundsByUser(userId, page, limit);
}

export async function getPendingRefunds(): Promise<RefundDocument[]> {
  return listPendingRefunds();
}

// ---------------------------------------------------------------------------
// Helper: get payment by reference
// ---------------------------------------------------------------------------

async function getPaymentByReference(reference: string) {
  // Import dynamically to avoid circular dependency
  const { getPaymentByReference } = await import('../payments/data');
  return getPaymentByReference(reference);
}

// ---------------------------------------------------------------------------
// Helper: Paystack refund API
// ---------------------------------------------------------------------------

async function paystackRefund(
  secretKey: string,
  transactionReference: string,
  amountKobo: number,
): Promise<{ success: boolean; refundId?: string; error?: string }> {
  try {
    const response = await fetch('https://api.paystack.co/refund', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        transaction: transactionReference,
        amount: amountKobo, // kobo
      }),
    });

    const data = await response.json();

    if (!data.status) {
      return { success: false, error: data.message || 'Refund failed' };
    }

    return {
      success: true,
      refundId: data.data.id,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Refund request failed',
    };
  }
}

// ---------------------------------------------------------------------------
// Helper: list orders by event
// ---------------------------------------------------------------------------

async function listOrdersByEvent(eventId: string, page: number, limit: number) {
  const { listEventOrders } = await import('../orders/service');
  return listEventOrders(eventId, page, limit);
}

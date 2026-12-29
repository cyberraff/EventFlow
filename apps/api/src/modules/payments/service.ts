/**
 * Payments service — business logic layer.
 * No HTTP (req/res).
 *
 * Core flows (spec section 8.2):
 * 1. Client calls POST /orders/:id/pay → server initialises Paystack transaction
 *    with unique reference, amount in kobo, organizer's subaccount, platform fee
 *    (sent as Paystack's transaction_charge), returns authorization URL.
 * 2. Paystack calls POST /webhooks/paystack → server:
 *    - verifies x-paystack-signature (HMAC SHA512 of raw body with secret key)
 *    - records event in webhookEvents (unique key makes replays harmless)
 *    - calls Paystack verify endpoint to confirm status and amount
 *    - checks amount matches order total
 *    - fulfils order in a transaction (idempotent: skip if already paid)
 *
 * Edge cases: webhook before redirect, duplicate webhook, webhook before redirect,
 * payment succeeds after reservation expired, amount mismatch, user abandons payment.
 */

import crypto from 'crypto';
import mongoose, { ClientSession } from 'mongoose';
import {
  createPayment,
  getPaymentByReference,
  createWebhookEvent,
  getWebhookEventByCompositeKey,
  markWebhookEventProcessed,
  markWebhookEventFailed,
  getPaymentByOrderId,
} from './data';
import { confirmOrderPayment } from '../orders/service';
import { getOrderById, reserveTicketTypeInventory, getReservationExpiry } from '../orders/data';
import { getEventById } from '../events/data';
import { getUserById } from '../users/data';
import { issueTicketsForOrder, signQrPayload } from '../tickets/service';
import { sendOrderConfirmationEmail } from '../notifications/service';
import { logger } from '../../config/logger';

// ---------------------------------------------------------------------------
// Paystack API client (using native fetch)
// ---------------------------------------------------------------------------

const PAYSTACK_BASE_URL = 'https://api.paystack.co';

function paystackHeaders(secretKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${secretKey}`,
    'Content-Type': 'application/json',
  };
}

async function paystackInitialize(
  secretKey: string,
  payload: {
    email: string;
    amount: number; // kobo
    reference: string;
    callback_url: string;
    metadata: string;
    subaccount?: string;
    transaction_charge?: string; // kobo, platform fee (Paystack expects string)
  },
): Promise<{ authorization_url: string; reference: string; access_code: string }> {
  const response = await fetch(`${PAYSTACK_BASE_URL}/transaction/initialize`, {
    method: 'POST',
    headers: paystackHeaders(secretKey),
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!data.status) {
    throw new Error(data.message || 'Paystack initialization failed');
  }

  return {
    authorization_url: data.data.authorization_url,
    reference: data.data.reference,
    access_code: data.data.access_code,
  };
}

async function paystackVerify(
  secretKey: string,
  reference: string,
): Promise<{
  status: string;
  amount: number; // kobo
  reference: string;
  paidAt: string;
  customer: { email: string };
  metadata?: Record<string, unknown>;
}> {
  const response = await fetch(`${PAYSTACK_BASE_URL}/transaction/verify/${reference}`, {
    method: 'GET',
    headers: paystackHeaders(secretKey),
  });

  const data = await response.json();

  if (!data.status) {
    throw new Error(data.message || 'Paystack verification failed');
  }

  return {
    status: data.data.status,
    amount: data.data.amount,
    reference: data.data.reference,
    paidAt: data.data.paid_at,
    customer: data.data.customer,
    metadata: data.data.metadata,
  };
}

// ---------------------------------------------------------------------------
// Paystack refund (auto-refund for expired reservation + late payment)
// ---------------------------------------------------------------------------

async function paystackRefund(
  secretKey: string,
  reference: string,
  amount: number,
): Promise<{ status: string; reference: string }> {
  const response = await fetch(`${PAYSTACK_BASE_URL}/refund`, {
    method: 'POST',
    headers: paystackHeaders(secretKey),
    body: JSON.stringify({ transaction: reference, amount }),
  });

  const data = await response.json();

  if (!data.status) {
    throw new Error(data.message || 'Paystack refund failed');
  }

  return {
    status: data.data.status,
    reference: data.data.reference,
  };
}

// ---------------------------------------------------------------------------
// Webhook signature verification (HMAC SHA512)
// Per spec 8.2: requires raw body captured before JSON parsing (done in app.ts)
// ---------------------------------------------------------------------------

export function verifyPaystackSignature(
  rawBody: Buffer,
  signature: string,
  secret: string,
): boolean {
  if (!signature || typeof signature !== 'string') return false;

  const hmac = crypto.createHmac('sha512', secret);
  hmac.update(rawBody);
  const digest = hmac.digest('hex');

  const digestBuf = Buffer.from(digest, 'utf8');
  const signatureBuf = Buffer.from(signature, 'utf8');

  // timingSafeEqual throws RangeError if the buffers differ in length
  if (digestBuf.length !== signatureBuf.length) return false;

  return crypto.timingSafeEqual(digestBuf, signatureBuf);
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class PaymentError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400,
  ) {
    super(message);
    this.name = 'PaymentError';
  }
}

// ---------------------------------------------------------------------------
// Initialize Paystack payment (POST /orders/:id/pay)
// ---------------------------------------------------------------------------

export async function initializePayment(input: {
  orderId: string;
  paystackSecretKey: string;
  paystackPublicKey: string;
  callbackUrl: string;
  organizerSubaccountCode?: string;
  platformFeeKobo?: number;
}): Promise<{
  authorizationUrl: string;
  reference: string;
  accessCode: string;
}> {
  const { orderId, paystackSecretKey, callbackUrl } = input;

  const order = await getOrderById(orderId);
  logger.debug({ orderId, found: !!order }, 'Looking up order');
  if (!order) {
    throw new PaymentError('order_not_found', 'Order not found', 404);
  }

  if (order.status !== 'pending') {
    throw new PaymentError(
      'invalid_order_status',
      `Cannot initialize payment for order in ${order.status} status`,
      400,
    );
  }

  // Check reservation hasn't expired
  if (new Date(order.reservationExpiresAt) < new Date()) {
    throw new PaymentError(
      'reservation_expired',
      'Reservation has expired. Please start a new order.',
      409,
    );
  }

  // Idempotent: if payment already initialized, re-initialize with a fresh reference
  const existingPayment = await getPaymentByOrderId(orderId);
  if (existingPayment && existingPayment.status === 'initialized') {
    // Cleanly re-initialize: generate fresh reference and update the payment record
    const reference = `evtflow_${order.orderNumber}_${Date.now()}`;

    const amountKobo = order.totalKobo;

    const paystackInit = await paystackInitialize(paystackSecretKey, {
      email: order.buyerEmail,
      amount: amountKobo,
      reference,
      callback_url: callbackUrl,
      metadata: JSON.stringify({
        order_id: orderId,
        order_number: order.orderNumber,
        event_id: order.eventId.toString(),
        user_id: order.userId.toString(),
      }),
      subaccount: input.organizerSubaccountCode,
      transaction_charge:
        input.platformFeeKobo !== undefined && input.platformFeeKobo > 0
          ? input.platformFeeKobo.toString()
          : undefined,
    });

    // Update existing payment record with new reference
    existingPayment.reference = paystackInit.reference;
    existingPayment.amountKobo = amountKobo;
    await existingPayment.save();

    logger.info(
      {
        orderId,
        reference: paystackInit.reference,
        amountKobo,
        eventId: order.eventId.toString(),
        reinitialized: true,
      },
      'Paystack payment re-initialized',
    );

    return {
      authorizationUrl: paystackInit.authorization_url,
      reference: paystackInit.reference,
      accessCode: paystackInit.access_code,
    };
  }

  // Generate unique Paystack reference
  const reference = `evtflow_${order.orderNumber}_${Date.now()}`;

  const amountKobo = order.totalKobo;

  // Fetch organizer's paystack subaccount code from event organizer's profile
  const event = await getEventById(order.eventId.toString());
  let organizerSubaccountCode = input.organizerSubaccountCode;
  if (!organizerSubaccountCode && event) {
    const organizer = await getUserById(event.organizerId.toString());
    organizerSubaccountCode = organizer?.organizerProfile?.paystackSubaccountCode;
  }

  const paystackInit = await paystackInitialize(paystackSecretKey, {
    email: order.buyerEmail,
    amount: amountKobo,
    reference,
    callback_url: callbackUrl,
    metadata: JSON.stringify({
      order_id: orderId,
      order_number: order.orderNumber,
      event_id: order.eventId.toString(),
      user_id: order.userId.toString(),
    }),
    subaccount: organizerSubaccountCode,
    transaction_charge:
      input.platformFeeKobo !== undefined && input.platformFeeKobo > 0
        ? input.platformFeeKobo.toString()
        : undefined,
  });

  // Create payment record
  await createPayment({
    orderId: new mongoose.Types.ObjectId(orderId),
    provider: 'paystack',
    reference: paystackInit.reference,
    amountKobo,
    status: 'initialized',
  });

  logger.info(
    {
      orderId,
      reference: paystackInit.reference,
      amountKobo,
      eventId: order.eventId.toString(),
      organizerSubaccountCode,
      platformFeeKobo: input.platformFeeKobo,
    },
    'Paystack payment initialized',
  );

  return {
    authorizationUrl: paystackInit.authorization_url,
    reference: paystackInit.reference,
    accessCode: paystackInit.access_code,
  };
}

// ---------------------------------------------------------------------------
// Handle Paystack webhook (POST /webhooks/paystack)
// ---------------------------------------------------------------------------

export async function handlePaystackWebhook(input: {
  rawBody: Buffer;
  signature: string;
  paystackSecretKey: string;
  paystackWebhookSecret: string;
}): Promise<{ eventType: string; reference: string; status: string }> {
  const { rawBody, signature, paystackSecretKey, paystackWebhookSecret } = input;

  // 1. Verify HMAC SHA512 signature
  const isValid = verifyPaystackSignature(rawBody, signature, paystackWebhookSecret);
  if (!isValid) {
    throw new PaymentError('invalid_signature', 'Invalid Paystack webhook signature', 401);
  }

  // 2. Parse payload
  let payload: any;
  try {
    payload = JSON.parse(rawBody.toString());
  } catch {
    throw new PaymentError('invalid_payload', 'Invalid webhook payload', 400);
  }

  const eventType = payload.event;
  const data = payload.data;
  const reference = data?.reference;

  if (!reference) {
    throw new PaymentError('missing_reference', 'Webhook payload missing reference', 400);
  }

  // Only charge.success events fulfil orders; acknowledge and ignore other event types
  if (eventType !== 'charge.success') {
    logger.debug({ eventType, reference }, 'Ignoring non-charge.success Paystack webhook');
    return { eventType, reference, status: 'ignored' };
  }

  // 3. Idempotency: check if this webhook event was already processed
  const compositeKey = `paystack_${eventType}_${reference}`;
  const existingWebhook = await getWebhookEventByCompositeKey(compositeKey);
  if (existingWebhook) {
    logger.debug({ compositeKey, eventType, reference }, 'Duplicate webhook event, skipping');
    return { eventType, reference, status: existingWebhook.status };
  }

  // 4. Record webhook event (pending) — the unique compositeKey guards against duplicate races
  let webhookEvent;
  try {
    webhookEvent = await createWebhookEvent({
      provider: 'paystack',
      eventId: payload.event?.toString(),
      compositeKey,
      type: eventType,
      payload,
    });
  } catch (err: any) {
    if (err?.code === 11000) {
      logger.debug(
        { compositeKey, eventType, reference },
        'Duplicate webhook event (race), skipping',
      );
      return { eventType, reference, status: 'processed' };
    }
    throw err;
  }

  try {
    // 5. Verify with Paystack server-side (never trust client-reported success)
    const verification = await paystackVerify(paystackSecretKey, reference);

    if (verification.status !== 'success') {
      await markWebhookEventFailed(webhookEvent._id.toString());
      throw new PaymentError(
        'payment_not_successful',
        `Paystack verification status is ${verification.status}`,
        400,
      );
    }

    // 6. Check amount matches order total
    const payment = await getPaymentByReference(reference);
    if (!payment) {
      throw new PaymentError('payment_not_found', 'Payment record not found', 404);
    }

    if (verification.amount !== payment.amountKobo) {
      await markWebhookEventFailed(webhookEvent._id.toString());
      throw new PaymentError(
        'amount_mismatch',
        `Paystack amount ${verification.amount} does not match order amount ${payment.amountKobo}`,
        400,
      );
    }

    // 7. Fulfil order in a transaction (idempotent: skip if already paid)
    const order = await getOrderById(payment.orderId.toString());
    if (!order) {
      throw new PaymentError('order_not_found', 'Order not found', 404);
    }

    if (order.status === 'paid') {
      // Already fulfilled — idempotent, skip
      await markWebhookEventProcessed(webhookEvent._id.toString());
      logger.info(
        { orderId: order._id, reference },
        'Order already paid, webhook fulfilled idempotently',
      );
      return { eventType, reference, status: 'processed' };
    }

    const session: ClientSession = await mongoose.startSession();
    session.startTransaction();

    try {
      // Handle expired reservation + late payment: try to re-reserve inventory
      if (order.status === 'expired') {
        logger.info({ orderId: order._id, reference }, 'Expired order, attempting re-reservation');

        let allReserved = true;
        for (const item of order.items) {
          const reserved = await reserveTicketTypeInventory(
            item.ticketTypeId.toString(),
            item.quantity,
            session,
          );
          if (!reserved) {
            allReserved = false;
            break;
          }
        }

        if (!allReserved) {
          // Stock unavailable — auto-refund via Paystack
          try {
            await paystackRefund(paystackSecretKey, reference, verification.amount);
          } catch (refundErr) {
            logger.error(
              { err: refundErr, reference, amount: verification.amount },
              'Auto-refund failed for expired order',
            );
          }
          await session.abortTransaction();
          await markWebhookEventProcessed(webhookEvent._id.toString());
          logger.info(
            { orderId: order._id, reference },
            'Order expired, stock unavailable, auto-refunded',
          );
          return { eventType, reference, status: 'refunded' };
        }

        // Re-reservation succeeded — update order back to pending
        order.status = 'pending';
        order.reservationExpiresAt = getReservationExpiry();
        await order.save({ session });
        logger.info(
          { orderId: order._id, reference },
          'Expired order re-reserved, proceeding with payment confirmation',
        );
      }

      // Confirm payment: move reserved → sold, mark order paid (reuse this transaction)
      await confirmOrderPayment(payment.orderId.toString(), reference, session);

      // Issue tickets for the order
      const issuedTickets = await issueTicketsForOrder(payment.orderId.toString(), session);

      // Update payment record
      payment.status = 'success';
      payment.rawVerifyResponse = verification;
      payment.paidAt = new Date(verification.paidAt);
      await payment.save({ session });

      await session.commitTransaction();

      await markWebhookEventProcessed(webhookEvent._id.toString());

      logger.info(
        {
          orderId: order._id,
          orderNumber: order.orderNumber,
          reference,
          amountKobo: payment.amountKobo,
        },
        'Order fulfilled via Paystack webhook',
      );

      // Enqueue order confirmation email (non-blocking — payment already committed)
      try {
        const event = await getEventById(order.eventId.toString());
        const firstTicket = issuedTickets[0];
        await sendOrderConfirmationEmail({
          to: order.buyerEmail,
          orderId: order._id.toString(),
          orderNumber: order.orderNumber,
          eventTitle: event?.title ?? 'EventFlow Event',
          ticketCount: issuedTickets.length,
          qrPayload: firstTicket
            ? signQrPayload(firstTicket._id.toString(), firstTicket.code, order.eventId.toString())
            : '',
          ticketCodes: issuedTickets.map((t) => t.code),
        });
      } catch (emailErr) {
        logger.error(
          { err: emailErr, orderId: order._id },
          'Failed to enqueue order confirmation email',
        );
      }

      return { eventType, reference, status: 'processed' };
    } catch (err) {
      await session.abortTransaction();
      throw err;
    } finally {
      session.endSession();
    }
  } catch (err) {
    await markWebhookEventFailed(webhookEvent._id.toString());
    if (err instanceof PaymentError) throw err;
    logger.error({ err, reference }, 'Webhook processing failed');
    throw new PaymentError('webhook_processing_failed', 'Webhook processing failed', 500);
  }
}

// ---------------------------------------------------------------------------
// Get payment by order ID (for order status page polling)
// ---------------------------------------------------------------------------

export async function getPaymentStatus(orderId: string): Promise<{
  status: string;
  reference?: string;
  paidAt?: Date;
} | null> {
  const payment = await getPaymentByOrderId(orderId);
  if (!payment) return null;

  return {
    status: payment.status,
    reference: payment.reference,
    paidAt: payment.paidAt,
  };
}

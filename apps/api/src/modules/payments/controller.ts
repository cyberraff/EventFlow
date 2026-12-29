/**
 * Payments controller — HTTP layer only.
 * Parses request, calls service, sends response. No business logic here.
 */

import { Request, Response, NextFunction } from 'express';
import {
  initializePayment,
  handlePaystackWebhook as paystackWebhookService,
  getPaymentStatus,
  PaymentError,
} from './service';
import { getEnv } from '../../config/env';
import { getOrderAccess } from '../../utils/access';
import { getEventById } from '../events/data';
import { getUserById } from '../users/data';
import { issueTicketsForOrder, signQrPayload } from '../tickets/service';
import { confirmOrderPayment } from '../orders/service';
import { sendOrderConfirmationEmail } from '../notifications/service';
import { logger } from '../../config/logger';
import type { AuthenticatedRequest } from '../../middleware/auth';

// ---------------------------------------------------------------------------
// POST /orders/:id/pay — Initialise Paystack payment
// ---------------------------------------------------------------------------

export async function handleInitializePayment(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.authUser) {
      res.status(401).json({
        error: { code: 'unauthorized', message: 'Authentication required' },
      });
      return;
    }

    const orderId = req.params.id;
    const env = getEnv();

    if (!env.PAYSTACK_SECRET_KEY) {
      res.status(500).json({
        error: { code: 'payment_config_error', message: 'Paystack not configured' },
      });
      return;
    }

    const { order, allowed } = await getOrderAccess(orderId, req.authUser);
    if (!order) {
      res.status(404).json({
        error: { code: 'order_not_found', message: 'Order not found' },
      });
      return;
    }
    if (!allowed) {
      res.status(403).json({
        error: { code: 'forbidden', message: 'You do not have access to this order' },
      });
      return;
    }

    // Handle free orders: skip Paystack, confirm inventory + mark paid + issue tickets immediately
    if (order.totalKobo === 0) {
      await confirmOrderPayment(orderId, `FREE_${order.orderNumber}`);
      const issuedTickets = await issueTicketsForOrder(orderId);
      try {
        const freeEvent = await getEventById(order.eventId.toString());
        const firstTicket = issuedTickets[0];
        await sendOrderConfirmationEmail({
          to: order.buyerEmail,
          orderId,
          orderNumber: order.orderNumber,
          eventTitle: freeEvent?.title ?? 'EventFlow Event',
          ticketCount: issuedTickets.length,
          qrPayload: firstTicket
            ? signQrPayload(firstTicket._id.toString(), firstTicket.code, order.eventId.toString())
            : '',
          ticketCodes: issuedTickets.map((t) => t.code),
        });
      } catch (emailErr) {
        logger.error({ err: emailErr, orderId }, 'Failed to enqueue free order confirmation email');
      }
      res.json({
        data: {
          authorizationUrl: null,
          reference: `FREE_${order.orderNumber}`,
          accessCode: null,
          status: 'paid',
          message: 'Free order confirmed and tickets issued',
        },
      });
      return;
    }

    // Fetch organizer's paystack subaccount code from event organizer's profile
    const event = await getEventById(order.eventId.toString());
    let organizerSubaccountCode: string | undefined;
    if (event) {
      const organizer = await getUserById(event.organizerId.toString());
      organizerSubaccountCode = organizer?.organizerProfile?.paystackSubaccountCode;
    }

    const result = await initializePayment({
      orderId,
      paystackSecretKey: env.PAYSTACK_SECRET_KEY,
      paystackPublicKey: env.PAYSTACK_PUBLIC_KEY,
      callbackUrl: `${env.WEB_BASE_URL}/orders/${orderId}/status`,
      organizerSubaccountCode,
      platformFeeKobo: order.platformFeeKobo,
    });

    res.json({
      data: {
        authorizationUrl: result.authorizationUrl,
        reference: result.reference,
        accessCode: result.accessCode,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /webhooks/paystack — Paystack webhook (signature verified)
// ---------------------------------------------------------------------------

export async function handlePaystackWebhook(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const signature = req.headers['x-paystack-signature'] as string;
    const rawBody = (req as any).rawBody;

    if (!signature) {
      res.status(401).json({
        error: { code: 'missing_signature', message: 'Missing Paystack signature' },
      });
      return;
    }

    if (!rawBody) {
      res.status(400).json({
        error: { code: 'missing_body', message: 'Missing raw body' },
      });
      return;
    }

    const env = getEnv();

    const result = await paystackWebhookService({
      rawBody,
      signature,
      paystackSecretKey: env.PAYSTACK_SECRET_KEY,
      paystackWebhookSecret: env.PAYSTACK_WEBHOOK_SECRET,
    });

    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /orders/:id/payment-status — Payment status (for polling)
// ---------------------------------------------------------------------------

export async function handleGetPaymentStatus(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.authUser) {
      res.status(401).json({
        error: { code: 'unauthorized', message: 'Authentication required' },
      });
      return;
    }

    const orderId = req.params.id;

    const { order, allowed } = await getOrderAccess(orderId, req.authUser);
    if (!order) {
      res.status(404).json({
        error: { code: 'order_not_found', message: 'Order not found' },
      });
      return;
    }
    if (!allowed) {
      res.status(403).json({
        error: { code: 'forbidden', message: 'You do not have access to this order' },
      });
      return;
    }

    const status = await getPaymentStatus(orderId);
    if (!status) {
      res.status(404).json({
        error: { code: 'not_found', message: 'Payment not found' },
      });
      return;
    }

    res.json({ data: status });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Error handler for PaymentError
// ---------------------------------------------------------------------------

export function paymentErrorHandler(
  err: Error,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (err instanceof PaymentError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }
  next(err);
}

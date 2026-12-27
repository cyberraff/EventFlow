/**
 * Notifications service — business logic for email jobs.
 * Enqueues BullMQ jobs; the worker process handles actual sending.
 * Follows the layering rule: no req/res, pure business logic.
 */

import { createEmailProvider } from './provider';
import { enqueueEmail, enqueueOrderExpiry, enqueueRefund } from './queue';
import type { EmailJobData, EmailProvider } from './emailTypes';
import { logger } from '../../config/logger';

// ---------------------------------------------------------------------------
// Email provider (lazy singleton)
// ---------------------------------------------------------------------------

let emailProvider: EmailProvider | null = null;

function getEmailProvider(): EmailProvider {
  if (!emailProvider) {
    emailProvider = createEmailProvider();
  }
  return emailProvider;
}

// ---------------------------------------------------------------------------
// Send verification email (after registration)
// ---------------------------------------------------------------------------

export async function sendVerificationEmail(to: string, verificationToken: string): Promise<void> {
  await enqueueEmail({
    type: 'verification',
    to,
    verificationToken,
  });
  logger.info({ to }, 'Verification email enqueued');
}

// ---------------------------------------------------------------------------
// Send password reset email
// ---------------------------------------------------------------------------

export async function sendPasswordResetEmail(to: string, resetToken: string): Promise<void> {
  await enqueueEmail({
    type: 'password_reset',
    to,
    resetToken,
  });
  logger.info({ to }, 'Password reset email enqueued');
}

// ---------------------------------------------------------------------------
// Send order confirmation email (after successful payment)
// ---------------------------------------------------------------------------

export async function sendOrderConfirmationEmail(data: {
  to: string;
  orderId: string;
  orderNumber: string;
  eventTitle: string;
  ticketCount: number;
  qrPayload: string;
  ticketCodes: string[];
}): Promise<void> {
  await enqueueEmail({
    type: 'order_confirmation',
    to: data.to,
    orderId: data.orderId,
    orderNumber: data.orderNumber,
    eventTitle: data.eventTitle,
    ticketCount: data.ticketCount,
    qrPayload: data.qrPayload,
    ticketCodes: data.ticketCodes,
  });
  logger.info(
    { to: data.to, orderId: data.orderId, orderNumber: data.orderNumber },
    'Order confirmation email enqueued',
  );
}

// ---------------------------------------------------------------------------
// Send refund update email
// ---------------------------------------------------------------------------

export async function sendRefundUpdateEmail(data: {
  to: string;
  refundId: string;
  refundStatus: string;
  refundAmountKobo?: number;
}): Promise<void> {
  await enqueueEmail({
    type: 'refund_update',
    to: data.to,
    refundId: data.refundId,
    refundStatus: data.refundStatus,
    refundAmountKobo: data.refundAmountKobo,
  });
  logger.info(
    { to: data.to, refundId: data.refundId, status: data.refundStatus },
    'Refund update email enqueued',
  );
}

// ---------------------------------------------------------------------------
// Send event cancellation email
// ---------------------------------------------------------------------------

export async function sendEventCancellationEmail(data: {
  to: string;
  eventId: string;
  eventSlug: string;
  cancelledBy: string;
}): Promise<void> {
  await enqueueEmail({
    type: 'event_cancellation',
    to: data.to,
    eventId: data.eventId,
    eventSlug: data.eventSlug,
    cancelledBy: data.cancelledBy,
  });
  logger.info(
    { to: data.to, eventId: data.eventId, eventSlug: data.eventSlug },
    'Event cancellation email enqueued',
  );
}

// ---------------------------------------------------------------------------
// Send organizer approval result email
// ---------------------------------------------------------------------------

export async function sendOrganizerApprovalEmail(data: {
  to: string;
  organizerId: string;
  organizerName: string;
  status: 'approved' | 'rejected';
  reviewNote?: string;
}): Promise<void> {
  await enqueueEmail({
    type: 'organizer_approval',
    to: data.to,
    organizerId: data.organizerId,
    organizerName: data.organizerName,
    status: data.status,
    reviewNote: data.reviewNote,
  });
  logger.info(
    { to: data.to, organizerId: data.organizerId, status: data.status },
    'Organizer approval email enqueued',
  );
}

// ---------------------------------------------------------------------------
// Direct email send (sync, used by worker)
// ---------------------------------------------------------------------------

export async function sendEmailDirectly(data: EmailJobData): Promise<{ messageId: string }> {
  return getEmailProvider().send(data);
}

// ---------------------------------------------------------------------------
// Order expiry enqueue helper (called from orders service)
// ---------------------------------------------------------------------------

export async function scheduleOrderExpiry(orderId: string, delayMinutes: number): Promise<void> {
  const delayMs = delayMinutes * 60 * 1000;
  await enqueueOrderExpiry(orderId, delayMs);
  logger.info({ orderId, delayMinutes }, 'Order expiry scheduled');
}

// ---------------------------------------------------------------------------
// Refund job enqueue helper
// ---------------------------------------------------------------------------

export async function scheduleRefundJob(data: {
  refundId: string;
  orderId: string;
  amountKobo: number;
  ticketIds: string[];
}): Promise<void> {
  await enqueueRefund(data);
  logger.info({ refundId: data.refundId, orderId: data.orderId }, 'Refund job scheduled');
}

/**
 * Payments data access layer.
 * Payment and webhook event CRUD operations.
 */

import {
  PaymentModel,
  WebhookEventModel,
  type PaymentDocument,
  type WebhookEventDocument,
} from './model';
import { Types } from 'mongoose';
import type { WebhookStatus } from '@eventflow/shared';

// ---------------------------------------------------------------------------
// Payment CRUD
// ---------------------------------------------------------------------------

export async function createPayment(data: Partial<PaymentDocument>): Promise<PaymentDocument> {
  const payment = await PaymentModel.create(data);
  return payment;
}

export async function getPaymentById(id: string): Promise<PaymentDocument | null> {
  return PaymentModel.findById(id);
}

export async function getPaymentByReference(reference: string): Promise<PaymentDocument | null> {
  return PaymentModel.findOne({ reference });
}

export async function getPaymentByOrderId(orderId: string): Promise<PaymentDocument | null> {
  return PaymentModel.findOne({ orderId: new Types.ObjectId(orderId) });
}

export async function updatePayment(
  id: string,
  updates: Partial<PaymentDocument>,
): Promise<PaymentDocument | null> {
  return PaymentModel.findByIdAndUpdate(id, { $set: updates }, { new: true, runValidators: true });
}

// ---------------------------------------------------------------------------
// Webhook event CRUD (idempotency)
// ---------------------------------------------------------------------------

export async function createWebhookEvent(data: {
  provider: string;
  eventId?: string;
  compositeKey: string;
  type: string;
  payload: Record<string, unknown>;
}): Promise<WebhookEventDocument> {
  const webhookEvent = await WebhookEventModel.create({
    ...data,
    status: 'pending',
  });
  return webhookEvent;
}

export async function getWebhookEventByCompositeKey(
  compositeKey: string,
): Promise<WebhookEventDocument | null> {
  return WebhookEventModel.findOne({ compositeKey });
}

export async function markWebhookEventProcessed(
  id: string,
  status: WebhookStatus = 'processed',
): Promise<void> {
  await WebhookEventModel.findByIdAndUpdate(id, {
    $set: { status, processedAt: new Date() },
  });
}

export async function markWebhookEventFailed(id: string): Promise<void> {
  await WebhookEventModel.findByIdAndUpdate(id, {
    $set: { status: 'failed', processedAt: new Date() },
  });
}

export type { PaymentDocument };

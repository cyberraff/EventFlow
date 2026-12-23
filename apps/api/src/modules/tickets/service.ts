/**
 * Tickets service — business logic layer.
 * No HTTP (req/res).
 *
 * Core flows (spec sections 4.5, 8.3):
 * 1. Ticket issuance: one ticket per unit purchased, each with unique code + signed QR payload
 * 2. QR payload: ticketId.code.signature (HMAC of ticket ID + event ID)
 * 3. PDF generation on demand (stub — implemented with pdfkit in later step)
 */

import crypto from 'crypto';
import { getTicketById } from './data';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';
import type { TicketDocument } from './model';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class TicketError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400,
  ) {
    super(message);
    this.name = 'TicketError';
  }
}

// ---------------------------------------------------------------------------
// QR code signing
// Per spec section 8.3: QR payload = ticketId.code.signature
// Signature = HMAC(ticketId + eventId, serverSecret)
// ---------------------------------------------------------------------------

export function signQrPayload(ticketId: string, code: string, eventId: string): string {
  const { JWT_ACCESS_SECRET: serverSecret } = getEnv();
  const message = `${ticketId}.${code}.${eventId}`;
  const signature = crypto.createHmac('sha256', serverSecret).update(message).digest('hex');
  return `${ticketId}.${code}.${signature}`;
}

export function verifyQrPayload(qrPayload: string): {
  ticketId: string;
  code: string;
  signature: string;
  valid: boolean;
} | null {
  const { JWT_ACCESS_SECRET: serverSecret } = getEnv();

  const [ticketId, code, signature] = qrPayload.split('.');

  if (!ticketId || !code || !signature) {
    return null;
  }

  const expectedSignature = crypto
    .createHmac('sha256', serverSecret)
    .update(`${ticketId}.${code}`)
    .digest('hex');

  if (signature !== expectedSignature) {
    return null;
  }

  return { ticketId, code, signature, valid: true };
}

// ---------------------------------------------------------------------------
// Issue tickets from a paid order
// Called after payment confirmation (one ticket per unit purchased)
// ---------------------------------------------------------------------------

export async function issueTicketsForOrder(orderId: string): Promise<TicketDocument[]> {
  // TODO: Fetch order items from orders service to get quantities per ticket type
  // For now, this is a placeholder that will be called from orders/payments flow
  logger.info({ orderId }, 'Ticket issuance called - stub');
  return [];
}

export async function generateTicketCode(): Promise<string> {
  // Generate a random, unguessable short code (spec 8.3)
  return crypto.randomBytes(6).toString('hex').toUpperCase(); // 12-char hex code
}

export async function getTicketDetail(ticketId: string): Promise<TicketDocument | null> {
  return getTicketById(ticketId);
}

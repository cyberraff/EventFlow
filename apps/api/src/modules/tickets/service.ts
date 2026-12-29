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
import { ClientSession, Types } from 'mongoose';
import { getOrderById } from '../orders/data';
import {
  createTicket,
  getTicketById,
  getTicketByIdPopulated,
  getTicketByOrderId,
  listTicketsByOwner,
} from './data';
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
// Per spec section 8.3: QR payload = ticketId.code.eventId.signature
// Signature = HMAC(ticketId.code.eventId, QR_SIGNING_SECRET)
// ---------------------------------------------------------------------------

function getQrSigningSecret(): string {
  const env = getEnv();
  if (env.QR_SIGNING_SECRET) return env.QR_SIGNING_SECRET;
  if (env.NODE_ENV === 'production') {
    throw new Error('QR_SIGNING_SECRET is required in production');
  }
  // Development fallback only
  return env.JWT_ACCESS_SECRET;
}

export function signQrPayload(ticketId: string, code: string, eventId: string): string {
  const message = `${ticketId}.${code}.${eventId}`;
  const signature = crypto.createHmac('sha256', getQrSigningSecret()).update(message).digest('hex');
  return `${message}.${signature}`;
}

export function verifyQrPayload(
  qrPayload: string,
  expectedEventId?: string,
): {
  ticketId: string;
  code: string;
  eventId: string;
  signature: string;
  valid: boolean;
} | null {
  const parts = qrPayload.split('.');
  if (parts.length !== 4) {
    return null;
  }

  const [ticketId, code, eventId, signature] = parts;
  if (!ticketId || !code || !eventId || !signature) {
    return null;
  }

  // Reject QR payloads generated for a different event
  if (expectedEventId && eventId !== expectedEventId) {
    return null;
  }

  const expectedSignature = crypto
    .createHmac('sha256', getQrSigningSecret())
    .update(`${ticketId}.${code}.${eventId}`)
    .digest('hex');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  if (sigBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  return { ticketId, code, eventId, signature, valid: true };
}

// ---------------------------------------------------------------------------
// Issue tickets from a paid order
// Called after payment confirmation (one ticket per unit purchased)
// ---------------------------------------------------------------------------

export async function issueTicketsForOrder(
  orderId: string,
  session?: ClientSession,
): Promise<TicketDocument[]> {
  // Idempotency: if tickets already exist for this order, return them
  const existing = await getTicketByOrderId(orderId, session);
  if (existing.length > 0) {
    return existing;
  }

  // Fetch the order (use session so uncommitted status='paid' inside a transaction is visible)
  const order = await getOrderById(orderId, session);
  if (!order) {
    throw new TicketError('order_not_found', 'Order not found', 404);
  }

  if (order.status !== 'paid') {
    throw new TicketError('order_not_paid', 'Tickets can only be issued for paid orders', 400);
  }

  const tickets: TicketDocument[] = [];

  // Create one ticket per unit purchased
  for (const item of order.items) {
    for (let i = 0; i < item.quantity; i++) {
      const code = await generateTicketCode();
      const ticket = await createTicket(
        {
          orderId: new Types.ObjectId(orderId),
          eventId: order.eventId,
          ticketTypeId: item.ticketTypeId,
          ownerId: order.userId,
          code,
          status: 'valid',
        },
        session,
      );
      tickets.push(ticket);
    }
  }

  logger.info({ orderId, ticketCount: tickets.length }, 'Tickets issued for order');

  return tickets;
}

export async function listTicketsForUser(userId: string): Promise<
  Array<{
    _id: Types.ObjectId;
    orderId: Types.ObjectId;
    eventId: Types.ObjectId;
    ticketTypeId: Types.ObjectId;
    ownerId: Types.ObjectId;
    code: string;
    status: string;
    createdAt: Date;
    event: {
      _id: Types.ObjectId;
      title: string;
      slug: string;
      startsAt: Date;
      endsAt: Date;
      venue: { name: string; address: string; city: string };
      category: string;
      coverImage?: string;
    };
    ticketType: {
      _id: Types.ObjectId;
      name: string;
      priceKobo: number;
    };
    qrPayload: string;
  }>
> {
  const tickets = await listTicketsByOwner(userId);

  return tickets.map((ticket) => {
    const event = ticket.eventId as any;
    const ticketType = ticket.ticketTypeId as any;
    const qrPayload = signQrPayload(ticket._id.toString(), ticket.code, ticket.eventId.toString());

    return {
      _id: ticket._id,
      orderId: ticket.orderId,
      eventId: ticket.eventId,
      ticketTypeId: ticket.ticketTypeId,
      ownerId: ticket.ownerId,
      code: ticket.code,
      status: ticket.status,
      createdAt: ticket.createdAt,
      event: {
        _id: event._id,
        title: event.title,
        slug: event.slug,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        venue: event.venue,
        category: event.category,
        coverImage: event.coverImage,
      },
      ticketType: {
        _id: ticketType._id,
        name: ticketType.name,
        priceKobo: ticketType.priceKobo,
      },
      qrPayload,
    };
  });
}

export async function generateTicketCode(): Promise<string> {
  // Generate a random, unguessable short code (spec 8.3)
  return crypto.randomBytes(6).toString('hex').toUpperCase(); // 12-char hex code
}

export async function getTicketDetail(ticketId: string): Promise<TicketDocument | null> {
  return getTicketById(ticketId);
}

export { getTicketByIdPopulated };

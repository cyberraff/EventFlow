/**
 * Check-in service — business logic layer.
 * No HTTP (req/res).
 *
 * Core flow (spec section 8.4): Exactly-once check-in using atomic findOneAndUpdate.
 * If null, look up why (already used, wrong event, cancelled, not found) and return precise result.
 * Every scan attempt (success or failure) is logged.
 */

import { createCheckinLog, getCheckinStats } from './data';
import { validateTicket, getTicketByCode } from '../tickets/data';
import { logger } from '../../config/logger';
import { Types } from 'mongoose';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class CheckinError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400,
  ) {
    super(message);
    this.name = 'CheckinError';
  }
}

// ---------------------------------------------------------------------------
// Validate check-in attempt
// Per spec section 8.4: atomic validation, exactly-once check-in
// ---------------------------------------------------------------------------

async function validateCheckin(input: {
  code: string;
  eventId: string;
  scannedBy: string;
}): Promise<{
  result: 'success' | 'already_used' | 'invalid' | 'wrong_event' | 'cancelled';
  ticketId?: string;
  ticketCode?: string;
}> {
  const { code, eventId, scannedBy } = input;

  // 1. Try atomic validation: valid -> used
  const ticket = await validateTicket(code, eventId, scannedBy);

  if (ticket) {
    // Success: ticket marked as used
    await createCheckinLog({
      eventId: new Types.ObjectId(eventId),
      ticketId: ticket._id as Types.ObjectId,
      scannedBy: new Types.ObjectId(scannedBy),
      result: 'success',
    });

    logger.info({ eventId, ticketId: ticket._id, code, scannedBy }, 'Check-in success');

    return {
      result: 'success',
      ticketId: ticket._id.toString(),
      ticketCode: ticket.code,
    };
  }

  // 2. Ticket not valid — determine why
  const existingTicket = await getTicketByCode(code);

  if (!existingTicket) {
    // Ticket code doesn't exist at all
    await createCheckinLog({
      eventId: new Types.ObjectId(eventId),
      ticketId: undefined,
      scannedBy: new Types.ObjectId(scannedBy),
      result: 'invalid',
    });

    logger.warn({ eventId, code, scannedBy }, 'Check-in invalid: ticket not found');

    return { result: 'invalid' };
  }

  // Ticket exists but not valid — check if it's for a different event
  if (existingTicket.eventId.toString() !== eventId) {
    await createCheckinLog({
      eventId: new Types.ObjectId(eventId),
      ticketId: existingTicket._id as Types.ObjectId,
      scannedBy: new Types.ObjectId(scannedBy),
      result: 'wrong_event',
    });

    logger.warn({ eventId, ticketId: existingTicket._id, code, scannedBy }, 'Check-in wrong event');

    return {
      result: 'wrong_event',
      ticketId: existingTicket._id.toString(),
      ticketCode: existingTicket.code,
    };
  }

  // Ticket is for this event but not "valid" — already used, cancelled, or refunded
  const result: 'already_used' | 'cancelled' =
    existingTicket.status === 'used' ? 'already_used' : 'cancelled';

  await createCheckinLog({
    eventId: new Types.ObjectId(eventId),
    ticketId: existingTicket._id as Types.ObjectId,
    scannedBy: new Types.ObjectId(scannedBy),
    result,
  });

  logger.warn(
    { eventId, ticketId: existingTicket._id, code, scannedBy, status: existingTicket.status },
    `Check-in ${result}`,
  );

  return {
    result,
    ticketId: existingTicket._id.toString(),
    ticketCode: existingTicket.code,
  };
}

export { validateCheckin, getCheckinStats };

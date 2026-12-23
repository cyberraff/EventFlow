/**
 * Tickets data access layer.
 * Ticket CRUD operations.
 */

import { TicketModel, type TicketDocument } from './model';
import { Types } from 'mongoose';

// ---------------------------------------------------------------------------
// Ticket CRUD
// ---------------------------------------------------------------------------

export async function createTicket(data: Partial<TicketDocument>): Promise<TicketDocument> {
  const ticket = await TicketModel.create(data);
  return ticket;
}

export async function getTicketById(id: string): Promise<TicketDocument | null> {
  return TicketModel.findById(id);
}

export async function getTicketByCode(code: string): Promise<TicketDocument | null> {
  return TicketModel.findOne({ code });
}

export async function getTicketByOrderId(orderId: string): Promise<TicketDocument[]> {
  return TicketModel.find({ orderId: new Types.ObjectId(orderId) });
}

export async function updateTicket(
  id: string,
  updates: Partial<TicketDocument>,
): Promise<TicketDocument | null> {
  return TicketModel.findByIdAndUpdate(id, { $set: updates }, { new: true, runValidators: true });
}

// ---------------------------------------------------------------------------
// Atomic check-in validation
// Per spec section 8.4: exactly-once check-in using findOneAndUpdate
// ---------------------------------------------------------------------------

export async function validateTicket(
  code: string,
  eventId: string,
): Promise<TicketDocument | null> {
  return TicketModel.findOneAndUpdate(
    { code, eventId: new Types.ObjectId(eventId), status: 'valid' },
    { $set: { status: 'used', usedAt: new Date() } },
    { new: true },
  );
}

export async function cancelTicketsByOrder(orderId: string): Promise<void> {
  await TicketModel.updateMany(
    { orderId: new Types.ObjectId(orderId), status: 'valid' },
    { $set: { status: 'cancelled' } },
  );
}

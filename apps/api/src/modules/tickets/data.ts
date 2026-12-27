/**
 * Tickets data access layer.
 * Ticket CRUD operations.
 */

import { TicketModel, type TicketDocument } from './model';
import { Types, type ClientSession } from 'mongoose';

// ---------------------------------------------------------------------------
// Ticket CRUD
// ---------------------------------------------------------------------------

export async function createTicket(
  data: Partial<TicketDocument>,
  session?: ClientSession,
): Promise<TicketDocument> {
  if (session) {
    const [ticket] = await TicketModel.create([data], { session });
    return ticket;
  }
  return TicketModel.create(data);
}

export async function getTicketById(id: string): Promise<TicketDocument | null> {
  return TicketModel.findById(id);
}

export async function getTicketByIdPopulated(
  id: string,
): Promise<(TicketDocument & { eventId: any; ticketTypeId: any }) | null> {
  return TicketModel.findById(id).populate('eventId').populate('ticketTypeId');
}

export async function getTicketByCode(code: string): Promise<TicketDocument | null> {
  return TicketModel.findOne({ code });
}

export async function getTicketByOrderId(
  orderId: string,
  session?: ClientSession,
): Promise<TicketDocument[]> {
  const query = TicketModel.find({ orderId: new Types.ObjectId(orderId) });
  if (session) query.session(session);
  return query;
}

export async function listTicketsByOwner(
  ownerId: string,
  session?: ClientSession,
): Promise<TicketDocument[]> {
  const query = TicketModel.find({ ownerId: new Types.ObjectId(ownerId) })
    .populate('eventId')
    .populate('ticketTypeId')
    .sort({ createdAt: -1 });
  if (session) query.session(session);
  return query;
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
  usedBy?: string,
): Promise<TicketDocument | null> {
  return TicketModel.findOneAndUpdate(
    { code, eventId: new Types.ObjectId(eventId), status: 'valid' },
    {
      $set: {
        status: 'used',
        usedAt: new Date(),
        ...(usedBy ? { usedBy: new Types.ObjectId(usedBy) } : {}),
      },
    },
    { new: true },
  );
}

export async function cancelTicketsByOrder(
  orderId: string,
  session?: ClientSession,
): Promise<void> {
  await TicketModel.updateMany(
    { orderId: new Types.ObjectId(orderId), status: 'valid' },
    { $set: { status: 'cancelled' } },
    { session },
  );
}

export async function cancelTicketsByIds(
  ticketIds: Types.ObjectId[],
  session?: ClientSession,
): Promise<void> {
  await TicketModel.updateMany(
    { _id: { $in: ticketIds }, status: 'valid' },
    { $set: { status: 'refunded' } },
    { session },
  );
}

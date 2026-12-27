/**
 * Events data access layer.
 * CRUD operations for Event and TicketType collections.
 */

import { EventModel, TicketTypeModel, type EventDocument, type TicketTypeDocument } from './model';
import { Types } from 'mongoose';

// ---------------------------------------------------------------------------
// Event CRUD
// ---------------------------------------------------------------------------

export async function createEvent(data: Partial<EventDocument>): Promise<EventDocument> {
  const event = await EventModel.create(data);
  return event;
}

export async function getEventById(id: string): Promise<EventDocument | null> {
  return EventModel.findById(id);
}

export async function getEventBySlug(slug: string): Promise<EventDocument | null> {
  return EventModel.findOne({ slug });
}

export async function updateEvent(
  id: string,
  updates: Partial<EventDocument>,
): Promise<EventDocument | null> {
  return EventModel.findByIdAndUpdate(id, { $set: updates }, { new: true, runValidators: true });
}

export async function deleteEvent(id: string): Promise<boolean> {
  const result = await EventModel.deleteOne({ _id: new Types.ObjectId(id) });
  return result.deletedCount === 1;
}

export async function submitEvent(
  id: string,
  status: 'pending_review' | 'published',
): Promise<EventDocument | null> {
  const updates: Partial<EventDocument> = { status };
  if (status === 'published') {
    updates.publishedAt = new Date();
  }
  return EventModel.findByIdAndUpdate(id, { $set: updates }, { new: true });
}

export async function cancelEvent(id: string): Promise<EventDocument | null> {
  return EventModel.findByIdAndUpdate(
    id,
    { $set: { status: 'cancelled', cancelledAt: new Date() } },
    { new: true },
  );
}

export async function listEvents(
  filter: Record<string, unknown>,
  page: number,
  limit: number,
  sortBy: 'startsAt' | 'title' = 'startsAt',
): Promise<{ events: EventDocument[]; total: number }> {
  const skip = (page - 1) * limit;
  const sort: Record<string, 1> = sortBy === 'title' ? { title: 1 } : { startsAt: 1 };
  const [events, total] = await Promise.all([
    EventModel.find(filter).sort(sort).skip(skip).limit(limit),
    EventModel.countDocuments(filter),
  ]);
  return { events, total };
}

export async function searchEvents(
  searchTerm: string,
  filter: Record<string, unknown>,
  page: number,
  limit: number,
  sortBy: 'startsAt' | 'title' = 'startsAt',
): Promise<{ events: EventDocument[]; total: number }> {
  const skip = (page - 1) * limit;
  const textFilter = {
    ...filter,
    $text: { $search: searchTerm },
  };
  const sort: Record<string, 1> = sortBy === 'title' ? { title: 1 } : { startsAt: 1 };
  const [events, total] = await Promise.all([
    EventModel.find(textFilter, { score: { $meta: 'textScore' } })
      .sort(sort)
      .skip(skip)
      .limit(limit),
    EventModel.countDocuments(textFilter),
  ]);
  return { events, total };
}

// ---------------------------------------------------------------------------
// TicketType CRUD
// ---------------------------------------------------------------------------

export async function createTicketType(
  data: Partial<TicketTypeDocument>,
): Promise<TicketTypeDocument> {
  const ticketType = await TicketTypeModel.create(data);
  return ticketType;
}

export async function getTicketTypeById(id: string): Promise<TicketTypeDocument | null> {
  return TicketTypeModel.findById(id);
}

export async function updateTicketType(
  id: string,
  updates: Partial<TicketTypeDocument>,
): Promise<TicketTypeDocument | null> {
  return TicketTypeModel.findByIdAndUpdate(
    id,
    { $set: updates },
    { new: true, runValidators: true },
  );
}

export async function deleteTicketType(id: string): Promise<boolean> {
  const result = await TicketTypeModel.deleteOne({ _id: new Types.ObjectId(id) });
  return result.deletedCount === 1;
}

export async function listTicketTypesByEvent(eventId: string): Promise<TicketTypeDocument[]> {
  return TicketTypeModel.find({ eventId });
}

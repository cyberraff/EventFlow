/**
 * Events service — business logic layer.
 * No HTTP (req/res). Handles event lifecycle, ticket types, publish flow, search.
 */

import { Types } from 'mongoose';
import {
  createEvent,
  getEventById,
  getEventBySlug,
  updateEvent,
  submitEvent,
  cancelEvent,
  listEvents,
  searchEvents,
  createTicketType,
  getTicketTypeById,
  updateTicketType,
  deleteTicketType,
  listTicketTypesByEvent,
} from './data';
import type { EventDocument, TicketTypeDocument } from './model';
import { cancelEventFanOut } from '../refunds/service';
import { enqueueRefund } from '../notifications/queue';
import { sendEventCancellationEmail } from '../notifications/service';
import { getOrderById } from '../orders/data';
import { getUserByEmail } from '../users/data';
import { logger } from '../../config/logger';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

class EventError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400,
  ) {
    super(message);
    this.name = 'EventError';
  }
}

// ---------------------------------------------------------------------------
// Event lifecycle
// ---------------------------------------------------------------------------

export async function createDraftEvent(
  organizerId: string,
  data: {
    title: string;
    description: string;
    category: string;
    venue: { name: string; address: string; city: string };
    startsAt: string;
    endsAt: string;
    timezone?: string;
    refundPolicy: { type: string; daysBeforeEvent?: number };
  },
): Promise<EventDocument> {
  const slug = data.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  // Check slug uniqueness
  const existing = await getEventBySlug(slug);
  if (existing) {
    throw new EventError('slug_already_exists', 'An event with this title already exists', 409);
  }

  const startsAt = new Date(data.startsAt);
  const endsAt = new Date(data.endsAt);

  if (endsAt <= startsAt) {
    throw new EventError('invalid_dates', 'End time must be after start time', 400);
  }

  return createEvent({
    ...data,
    organizerId,
    slug,
    startsAt,
    endsAt,
    status: 'draft',
    refundPolicy: data.refundPolicy || { type: 'organizer_discretion' },
  } as any);
}

export async function getEventDetail(
  slug: string,
): Promise<(EventDocument & { ticketTypes: TicketTypeDocument[] }) | null> {
  const event = await getEventBySlug(slug);
  if (!event) return null;

  const ticketTypes = (await listTicketTypesByEvent(event._id.toString())).filter(
    (tt) => !tt.isHidden,
  );

  return Object.assign(event.toObject(), { ticketTypes });
}

export async function updateDraftEvent(
  eventId: string,
  organizerId: string,
  updates: Partial<{
    title: string;
    description: string;
    category: string;
    venue: { name: string; address: string; city: string };
    startsAt: string;
    endsAt: string;
    timezone: string;
    refundPolicy: { type: string; daysBeforeEvent?: number };
  }>,
): Promise<EventDocument | null> {
  // Verify ownership
  const event = await getEventById(eventId);
  if (!event) {
    throw new EventError('event_not_found', 'Event not found', 404);
  }
  if (event.organizerId.toString() !== organizerId) {
    throw new EventError('forbidden', 'You do not own this event', 403);
  }
  if (event.status !== 'draft') {
    throw new EventError('event_not_draft', 'Only draft events can be updated', 400);
  }

  const updateData: Record<string, unknown> = { ...updates };
  if (updates.startsAt || updates.endsAt) {
    const startsAt = updates.startsAt ? new Date(updates.startsAt) : event.startsAt;
    const endsAt = updates.endsAt ? new Date(updates.endsAt) : event.endsAt;
    if (endsAt <= startsAt) {
      throw new EventError('invalid_dates', 'End time must be after start time', 400);
    }
    updateData.startsAt = startsAt;
    updateData.endsAt = endsAt;
  }

  if (updates.title && updates.title !== event.title) {
    const slug = updates.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const existing = await getEventBySlug(slug);
    if (existing && existing._id.toString() !== eventId) {
      throw new EventError('slug_already_exists', 'Slug already taken', 409);
    }
    updateData.slug = slug;
  }

  return updateEvent(eventId, updateData as any);
}

export async function submitEventForReview(
  eventId: string,
  organizerId: string,
): Promise<EventDocument | null> {
  const event = await getEventById(eventId);
  if (!event) {
    throw new EventError('event_not_found', 'Event not found', 404);
  }
  if (event.organizerId.toString() !== organizerId) {
    throw new EventError('forbidden', 'You do not own this event', 403);
  }
  if (event.status !== 'draft') {
    throw new EventError('invalid_status', 'Only draft events can be submitted', 400);
  }

  return submitEvent(eventId, 'pending_review');
}

export async function publishEvent(
  eventId: string,
  organizerId: string,
  autoPublish: boolean = false,
): Promise<EventDocument | null> {
  const event = await getEventById(eventId);
  if (!event) {
    throw new EventError('event_not_found', 'Event not found', 404);
  }
  if (event.organizerId.toString() !== organizerId) {
    throw new EventError('forbidden', 'You do not own this event', 403);
  }

  if (event.status === 'published') {
    throw new EventError('already_published', 'Event is already published', 400);
  }

  const status = autoPublish ? 'published' : 'pending_review';
  return submitEvent(eventId, status);
}

export async function cancelEventByOrganizer(
  eventId: string,
  organizerId: string,
): Promise<EventDocument | null> {
  const event = await getEventById(eventId);
  if (!event) {
    throw new EventError('event_not_found', 'Event not found', 404);
  }
  if (event.organizerId.toString() !== organizerId) {
    throw new EventError('forbidden', 'You do not own this event', 403);
  }
  if (event.status === 'cancelled') {
    throw new EventError('already_cancelled', 'Event is already cancelled', 400);
  }

  // Cancel the event
  const cancelledEvent = await cancelEvent(eventId);
  if (!cancelledEvent) {
    return null;
  }

  // Fan out refunds for all paid orders
  try {
    const { refundIds } = await cancelEventFanOut(eventId, organizerId);

    // Enqueue refund jobs and cancellation emails for each refund
    const { getRefundById } = await import('../refunds/data');
    const notifiedEmails = new Set<string>();
    for (const refundId of refundIds) {
      const refund = await getRefundById(refundId);
      if (refund) {
        await enqueueRefund({
          refundId: refund._id.toString(),
          orderId: refund.orderId.toString(),
          amountKobo: refund.amountKobo,
          ticketIds: refund.ticketIds.map((id) => id.toString()),
        });
        const order = await getOrderById(refund.orderId.toString());
        if (order?.buyerEmail && !notifiedEmails.has(order.buyerEmail)) {
          notifiedEmails.add(order.buyerEmail);
          try {
            await sendEventCancellationEmail({
              to: order.buyerEmail,
              eventId,
              eventSlug: cancelledEvent.slug,
              cancelledBy: organizerId,
            });
          } catch (emailErr) {
            logger.error(
              { err: emailErr, eventId, to: order.buyerEmail },
              'Failed to enqueue event cancellation email',
            );
          }
        }
      }
    }
    logger.info(
      { eventId, refundCount: refundIds.length },
      'Event cancellation refund fan-out completed',
    );
  } catch (err) {
    logger.error({ err, eventId }, 'Refund fan-out failed for cancelled event');
    // Don't fail the cancellation if refund fan-out fails
  }

  return cancelledEvent;
}

// ---------------------------------------------------------------------------
// Staff management
// ---------------------------------------------------------------------------

export async function addStaff(
  eventId: string,
  organizerId: string,
  userId?: string,
  email?: string,
): Promise<EventDocument | null> {
  const event = await getEventById(eventId);
  if (!event) {
    throw new EventError('event_not_found', 'Event not found', 404);
  }
  if (event.organizerId.toString() !== organizerId) {
    throw new EventError('forbidden', 'You do not own this event', 403);
  }

  let staffUserId: Types.ObjectId;

  if (userId) {
    staffUserId = new Types.ObjectId(userId);
  } else if (email) {
    const user = await getUserByEmail(email.toLowerCase());
    if (!user) {
      throw new EventError('user_not_found', 'User with this email not found', 404);
    }
    staffUserId = user._id;
  } else {
    throw new EventError('validation_error', 'Either userId or email is required', 400);
  }

  // Check if already staff
  if (event.staffIds.some((id) => id.toString() === staffUserId.toString())) {
    throw new EventError('already_staff', 'User is already staff for this event', 400);
  }

  return updateEvent(eventId, {
    staffIds: [...event.staffIds, staffUserId],
  });
}

export async function removeStaff(
  eventId: string,
  organizerId: string,
  userId: string,
): Promise<EventDocument | null> {
  const event = await getEventById(eventId);
  if (!event) {
    throw new EventError('event_not_found', 'Event not found', 404);
  }
  if (event.organizerId.toString() !== organizerId) {
    throw new EventError('forbidden', 'You do not own this event', 403);
  }

  const staffUserId = new Types.ObjectId(userId);

  // Check if is staff
  if (!event.staffIds.some((id) => id.toString() === staffUserId.toString())) {
    throw new EventError('not_staff', 'User is not staff for this event', 400);
  }

  return updateEvent(eventId, {
    staffIds: event.staffIds.filter((id) => id.toString() !== staffUserId.toString()),
  });
}

// ---------------------------------------------------------------------------
// Public search / listing
// ---------------------------------------------------------------------------

export async function listPublicEvents(
  filter: Record<string, unknown>,
  page: number,
  limit: number,
  sortBy: 'startsAt' | 'title' = 'startsAt',
): Promise<{ events: EventDocument[]; total: number }> {
  // Only published, future events appear publicly
  const now = new Date();
  const publicFilter: Record<string, unknown> = {
    ...filter,
    status: 'published',
    startsAt: { $gt: now },
  };
  return listEvents(publicFilter, page, limit, sortBy);
}

export async function listOrganizerEvents(
  organizerId: string,
  page = 1,
  limit = 50,
): Promise<{ events: EventDocument[]; total: number }> {
  return listEvents({ organizerId: new Types.ObjectId(organizerId) }, page, limit, 'startsAt');
}

export async function getManagedEventDetail(
  eventId: string,
  userId: string,
  isAdmin: boolean,
): Promise<{ event: EventDocument; ticketTypes: TicketTypeDocument[] } | null> {
  if (!Types.ObjectId.isValid(eventId)) {
    throw new EventError('invalid_event_id', 'Invalid event ID', 400);
  }
  const event = await getEventById(eventId);
  if (!event) return null;
  if (!isAdmin && event.organizerId.toString() !== userId) {
    throw new EventError('forbidden', 'You do not own this event', 403);
  }
  const ticketTypes = await listTicketTypesByEvent(event._id.toString());
  return { event, ticketTypes };
}

export async function searchPublicEvents(
  searchTerm: string,
  filter: Record<string, unknown>,
  page: number,
  limit: number,
  sortBy: 'startsAt' | 'title' = 'startsAt',
): Promise<{ events: EventDocument[]; total: number }> {
  const now = new Date();
  const publicFilter: Record<string, unknown> = {
    ...filter,
    status: 'published',
    startsAt: { $gt: now },
  };
  return searchEvents(searchTerm, publicFilter, page, limit, sortBy);
}

// ---------------------------------------------------------------------------
// Ticket types
// ---------------------------------------------------------------------------

export async function addTicketType(
  eventId: string,
  organizerId: string,
  data: {
    name: string;
    description: string;
    priceKobo: number;
    capacity: number;
    maxPerOrder: number;
    saleStartsAt: string;
    saleEndsAt: string;
    isHidden: boolean;
  },
): Promise<import('./model').TicketTypeDocument> {
  const event = await getEventById(eventId);
  if (!event) {
    throw new EventError('event_not_found', 'Event not found', 404);
  }
  if (event.organizerId.toString() !== organizerId) {
    throw new EventError('forbidden', 'You do not own this event', 403);
  }

  return createTicketType({
    eventId,
    ...data,
    saleStartsAt: new Date(data.saleStartsAt),
    saleEndsAt: new Date(data.saleEndsAt),
    sold: 0,
    reserved: 0,
  } as any);
}

export async function updateEventTicketType(
  eventId: string,
  ticketTypeId: string,
  organizerId: string,
  updates: Partial<{
    name: string;
    description: string;
    priceKobo: number;
    capacity: number;
    maxPerOrder: number;
    saleStartsAt: string;
    saleEndsAt: string;
    isHidden: boolean;
  }>,
): Promise<import('./model').TicketTypeDocument | null> {
  const event = await getEventById(eventId);
  if (!event) {
    throw new EventError('event_not_found', 'Event not found', 404);
  }
  if (event.organizerId.toString() !== organizerId) {
    throw new EventError('forbidden', 'You do not own this event', 403);
  }

  const ticketType = await getTicketTypeById(ticketTypeId);
  if (!ticketType) {
    throw new EventError('ticket_type_not_found', 'Ticket type not found', 404);
  }
  if (ticketType.eventId.toString() !== eventId) {
    throw new EventError('forbidden', 'Ticket type does not belong to this event', 403);
  }

  const updateData: Record<string, unknown> = { ...updates };
  if (updates.saleStartsAt) updateData.saleStartsAt = new Date(updates.saleStartsAt);
  if (updates.saleEndsAt) updateData.saleEndsAt = new Date(updates.saleEndsAt);

  // Reject capacity lower than sold + reserved
  if (updates.capacity !== undefined && updates.capacity < ticketType.sold + ticketType.reserved) {
    throw new EventError(
      'capacity_too_low',
      'Capacity cannot be less than sold + reserved tickets',
      400,
    );
  }

  return updateTicketType(ticketTypeId, updateData as any);
}

export async function removeTicketType(
  eventId: string,
  ticketTypeId: string,
  organizerId: string,
): Promise<boolean> {
  const event = await getEventById(eventId);
  if (!event) {
    throw new EventError('event_not_found', 'Event not found', 404);
  }
  if (event.organizerId.toString() !== organizerId) {
    throw new EventError('forbidden', 'You do not own this event', 403);
  }

  const ticketType = await getTicketTypeById(ticketTypeId);
  if (!ticketType) {
    throw new EventError('ticket_type_not_found', 'Ticket type not found', 404);
  }
  if (ticketType.eventId.toString() !== eventId) {
    throw new EventError('forbidden', 'Ticket type does not belong to this event', 403);
  }

  // Only remove if none sold or reserved (spec section 4.2)
  if (ticketType.sold > 0 || ticketType.reserved > 0) {
    throw new EventError(
      'ticket_type_sold',
      'Cannot delete ticket type with sold or reserved tickets',
      400,
    );
  }

  return deleteTicketType(ticketTypeId);
}

// ---------------------------------------------------------------------------
// Image upload (placeholder - implemented with Cloudinary in later step)
// ---------------------------------------------------------------------------

export async function uploadEventImage(
  eventId: string,
  organizerId: string,
  imageUrl: string,
): Promise<EventDocument | null> {
  const event = await getEventById(eventId);
  if (!event) {
    throw new EventError('event_not_found', 'Event not found', 404);
  }
  if (event.organizerId.toString() !== organizerId) {
    throw new EventError('forbidden', 'You do not own this event', 403);
  }

  return updateEvent(eventId, { coverImage: imageUrl });
}

export { EventError };

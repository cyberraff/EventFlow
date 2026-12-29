/**
 * Events controller — HTTP layer only.
 * Parses request, calls service, sends response. No business logic here.
 */

import { Request, Response, NextFunction } from 'express';
import {
  createDraftEvent,
  getEventDetail,
  updateDraftEvent,
  submitEventForReview,
  publishEvent,
  cancelEventByOrganizer,
  listPublicEvents,
  listOrganizerEvents,
  getManagedEventDetail,
  searchPublicEvents,
  addTicketType,
  updateEventTicketType,
  removeTicketType,
  uploadEventImage,
  addStaff,
  removeStaff,
  EventError,
} from './service';
import type { AuthenticatedRequest } from '../../middleware/auth';
import { getUserById } from '../users/data';

// ---------------------------------------------------------------------------
// GET /events/mine — List all events owned by the authenticated organizer
// ---------------------------------------------------------------------------

export async function handleListMyEvents(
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

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const { events, total } = await listOrganizerEvents(req.authUser.userId, page, limit);

    res.json({
      data: events,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /events/manage/:id — Fetch a single event by ID for owner/admin
// ---------------------------------------------------------------------------

export async function handleGetManagedEvent(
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

    const isAdmin = req.authUser.roles.includes('admin');
    const detail = await getManagedEventDetail(req.params.id, req.authUser.userId, isAdmin);
    if (!detail) {
      res.status(404).json({
        error: { code: 'event_not_found', message: 'Event not found' },
      });
      return;
    }

    res.json({
      data: {
        ...detail.event.toObject(),
        ticketTypes: detail.ticketTypes,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /events — Organizer create draft
// ---------------------------------------------------------------------------

export async function handleCreateEvent(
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

    const event = await createDraftEvent(req.authUser.userId, req.body);
    res.status(201).json({ data: event });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /events — Public search/listing
// ---------------------------------------------------------------------------

export async function handleListEvents(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as {
      city?: string;
      category?: string;
      search?: string;
      dateFrom?: string;
      dateTo?: string;
      sortBy?: 'startsAt' | 'title';
      page?: string;
      limit?: string;
    };

    const filter: Record<string, unknown> = {};
    if (query.city) filter['venue.city'] = query.city;
    if (query.category) filter.category = query.category;

    const dateFilter: Record<string, unknown> = {};
    if (query.dateFrom) dateFilter.$gte = new Date(query.dateFrom);
    if (query.dateTo) dateFilter.$lte = new Date(query.dateTo);
    if (Object.keys(dateFilter).length > 0) {
      filter.startsAt = dateFilter;
    }

    const page = query.page ? parseInt(query.page, 10) : 1;
    const limit = query.limit ? parseInt(query.limit, 10) : 20;
    const sortBy: 'startsAt' | 'title' = query.sortBy === 'title' ? 'title' : 'startsAt';

    let events: unknown[];
    let total: number;
    if (query.search) {
      const result = await searchPublicEvents(query.search, filter, page, limit, sortBy);
      events = result.events;
      total = result.total;
    } else {
      const result = await listPublicEvents(filter, page, limit, sortBy);
      events = result.events;
      total = result.total;
    }

    res.json({
      data: events,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /events/:slug — Public event detail
// ---------------------------------------------------------------------------

export async function handleGetEvent(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const event = await getEventDetail(req.params.slug);
    if (!event || event.status !== 'published') {
      res.status(404).json({
        error: { code: 'not_found', message: 'Event not found' },
      });
      return;
    }
    res.json({ data: event });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// PATCH /events/:id — Organizer update draft
// ---------------------------------------------------------------------------

export async function handleUpdateEvent(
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

    const event = await updateDraftEvent(req.params.id, req.authUser.userId, req.body);
    if (!event) {
      res.status(404).json({
        error: { code: 'not_found', message: 'Event not found' },
      });
      return;
    }
    res.json({ data: event });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /events/:id/submit — Submit for review or publish
// ---------------------------------------------------------------------------

export async function handleSubmitEvent(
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

    const { action } = req.body; // "submit" or "publish"

    let event;
    if (action === 'publish') {
      // Auto-publish only if organizer profile is approved (checked from DB, not token role)
      const user = await getUserById(req.authUser!.userId);
      const isTrusted = user?.organizerProfile?.status === 'approved';
      event = await publishEvent(req.params.id, req.authUser.userId, isTrusted);
    } else {
      event = await submitEventForReview(req.params.id, req.authUser.userId);
    }

    if (!event) {
      res.status(404).json({
        error: { code: 'not_found', message: 'Event not found' },
      });
      return;
    }
    res.json({ data: event });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /events/:id/cancel — Cancel event
// ---------------------------------------------------------------------------

export async function handleCancelEvent(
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

    const event = await cancelEventByOrganizer(req.params.id, req.authUser.userId);
    if (!event) {
      res.status(404).json({
        error: { code: 'not_found', message: 'Event not found' },
      });
      return;
    }
    res.json({ data: event });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /events/:id/staff — Invite or remove staff
// ---------------------------------------------------------------------------

export async function handleAddStaff(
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

    const { userId, email, action } = req.body;

    if (action === 'remove') {
      if (!userId) {
        res.status(400).json({
          error: { code: 'validation_error', message: 'userId is required for remove' },
        });
        return;
      }
      const event = await removeStaff(req.params.id, req.authUser.userId, userId);
      if (!event) {
        res.status(404).json({
          error: { code: 'not_found', message: 'Event not found' },
        });
        return;
      }
      res.json({ data: { message: 'Staff removed', staffIds: event.staffIds } });
      return;
    }

    // Default action: add
    const event = await addStaff(req.params.id, req.authUser.userId, userId, email);
    if (!event) {
      res.status(404).json({
        error: { code: 'not_found', message: 'Event not found' },
      });
      return;
    }
    res.status(201).json({ data: { message: 'Staff added', staffIds: event.staffIds } });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /events/:id/image — Upload cover image (Cloudinary)
// ---------------------------------------------------------------------------

export async function handleUploadImage(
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

    if (!req.file) {
      res.status(400).json({
        error: { code: 'validation_error', message: 'No file uploaded' },
      });
      return;
    }

    const { uploadToCloudinary, deleteFromCloudinary } = await import('./cloudinary');

    // If event already has a cover image with a Cloudinary public_id, delete old
    const existingEvent = await (await import('./data')).getEventById(req.params.id);
    if (existingEvent?.coverImage) {
      const publicId = existingEvent.coverImage.split('/').pop()?.split('.')[0];
      if (publicId) {
        await deleteFromCloudinary(`eventflow/events/${publicId}`).catch(() => {});
      }
    }

    const { url } = await uploadToCloudinary(
      req.file.buffer,
      `event-${req.params.id}-${Date.now()}`,
      req.file.mimetype,
    );

    const event = await uploadEventImage(req.params.id, req.authUser.userId, url);
    if (!event) {
      res.status(404).json({
        error: { code: 'not_found', message: 'Event not found' },
      });
      return;
    }
    res.json({ data: { ...event.toObject(), coverImage: url } });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /events/:id/ticket-types — Add ticket type
// ---------------------------------------------------------------------------

export async function handleAddTicketType(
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

    const ticketType = await addTicketType(req.params.id, req.authUser.userId, req.body);
    res.status(201).json({ data: ticketType });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// PATCH /events/:id/ticket-types/:typeId — Update ticket type
// ---------------------------------------------------------------------------

export async function handleUpdateTicketType(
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

    const ticketType = await updateEventTicketType(
      req.params.id,
      req.params.typeId,
      req.authUser.userId,
      req.body,
    );
    if (!ticketType) {
      res.status(404).json({
        error: { code: 'not_found', message: 'Ticket type not found' },
      });
      return;
    }
    res.json({ data: ticketType });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// DELETE /events/:id/ticket-types/:typeId — Remove ticket type
// ---------------------------------------------------------------------------

export async function handleDeleteTicketType(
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

    const success = await removeTicketType(req.params.id, req.params.typeId, req.authUser.userId);
    if (!success) {
      res.status(404).json({
        error: { code: 'not_found', message: 'Ticket type not found' },
      });
      return;
    }
    res.json({ data: { message: 'Ticket type removed' } });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Error handler for EventError
// ---------------------------------------------------------------------------

export function eventErrorHandler(
  err: Error,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (err instanceof EventError) {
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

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
  addTicketType,
  updateEventTicketType,
  removeTicketType,
  uploadEventImage,
  EventError,
} from './service';
import type { AuthenticatedRequest } from '../../middleware/auth';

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
    const filter: Record<string, unknown> = {};
    if (req.query.city) filter.city = req.query.city;
    if (req.query.category) filter.category = req.query.category;

    const page = req.query.page ? parseInt(String(req.query.page), 10) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 20;

    const { events, total } = await listPublicEvents(filter, page, limit);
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
      // Check if organizer is trusted for auto-publish (organizerProfile.status === 'approved')
      const user = req.authUser;
      const isTrusted = user.roles.includes('organizer');
      // In v1, admin approval is configurable; for now auto-publish if organizer role exists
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
// POST /events/:id/image — Upload cover image (placeholder URL)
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

    const { imageUrl } = req.body;
    const event = await uploadEventImage(req.params.id, req.authUser.userId, imageUrl);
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

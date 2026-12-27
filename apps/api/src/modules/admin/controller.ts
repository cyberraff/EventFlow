/**
 * Admin controller — HTTP layer only.
 * Parses request, calls service, sends response. No business logic here.
 * All endpoints protected by authenticate + authorizeRoles('admin').
 */

import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import {
  listUsers,
  buildUserListFilter,
  updateUserStatus,
  listPendingOrganizers,
  decideOrganizer,
  listEvents,
  buildEventListFilter,
  decideEvent,
  listOrders,
  buildOrderListFilter,
  getAuditLogs,
  AdminError,
} from './service';
import type { AuthenticatedRequest } from '../../middleware/auth';

// ---------------------------------------------------------------------------
// GET /api/v1/admin/users — List/search users
// ---------------------------------------------------------------------------

export async function handleListUsers(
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

    const query = req.query as unknown as {
      page?: string;
      limit?: string;
      search?: string;
      role?: string;
      status?: string;
    };

    const filter = await buildUserListFilter(query.search, query.role, query.status);
    const page = query.page ? parseInt(query.page, 10) : 1;
    const limit = query.limit ? parseInt(query.limit, 10) : 20;

    const { users, total } = await listUsers(filter, page, limit);

    res.json({
      data: users.map((u) => ({
        id: u._id,
        name: u.name,
        email: u.email,
        roles: u.roles,
        emailVerified: u.emailVerified,
        organizerProfile: u.organizerProfile,
        status: u.status,
        createdAt: (u as any).createdAt,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// PATCH /api/v1/admin/users/:id/status — Suspend/reactivate user
// ---------------------------------------------------------------------------

export async function handleUpdateUserStatus(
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

    const { id: userId } = req.params;
    const { status } = req.body as { status: 'active' | 'suspended' };

    const user = await updateUserStatus(userId, status, req.authUser.userId, req.ip ?? '');

    if (!user) {
      res.status(404).json({
        error: { code: 'not_found', message: 'User not found' },
      });
      return;
    }

    res.json({
      data: {
        id: user._id,
        status: user.status,
        message: `User ${status}`,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /api/v1/admin/organizers/pending — List pending organizer applications
// ---------------------------------------------------------------------------

export async function handleListPendingOrganizers(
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

    const page = req.query.page ? parseInt(String(req.query.page), 10) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 20;

    const { users, total } = await listPendingOrganizers(page, limit);

    res.json({
      data: users.map((u) => ({
        id: u._id,
        name: u.name,
        email: u.email,
        organizerProfile: u.organizerProfile,
        createdAt: (u as any).createdAt,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /api/v1/admin/organizers/:id/decision — Approve/reject organizer
// ---------------------------------------------------------------------------

export async function handleDecideOrganizer(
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

    const { id: organizerId } = req.params;
    const { decision, reviewNote, subaccountCode } = req.body as {
      decision: 'approve' | 'reject';
      reviewNote?: string;
      subaccountCode?: string;
    };

    const organizer = await decideOrganizer(
      organizerId,
      decision,
      req.authUser.userId,
      req.ip ?? '',
      reviewNote,
      subaccountCode,
    );

    if (!organizer) {
      res.status(404).json({
        error: { code: 'not_found', message: 'Organizer not found' },
      });
      return;
    }

    res.json({
      data: {
        id: organizer._id,
        email: organizer.email,
        organizerProfile: organizer.organizerProfile,
        roles: organizer.roles,
        message: `Organizer ${decision}`,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /api/v1/admin/events — List events (filter by status)
// ---------------------------------------------------------------------------

export async function handleListAdminEvents(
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

    const query = req.query as unknown as {
      page?: string;
      limit?: string;
      status?: string;
    };

    const filter = await buildEventListFilter(query.status);
    const page = query.page ? parseInt(query.page, 10) : 1;
    const limit = query.limit ? parseInt(query.limit, 10) : 20;

    const { events, total } = await listEvents(filter, page, limit);

    res.json({
      data: events.map((e) => ({
        id: e._id,
        title: e.title,
        slug: e.slug,
        status: e.status,
        organizerId: e.organizerId,
        startsAt: e.startsAt,
        endsAt: e.endsAt,
        reviewNote: e.reviewNote,
        createdAt: (e as any).createdAt,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /api/v1/admin/events/:id/decision — Approve/reject/suspend event
// ---------------------------------------------------------------------------

export async function handleDecideEvent(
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

    const { id: eventId } = req.params;
    const { decision, reviewNote } = req.body as {
      decision: 'approve' | 'reject' | 'suspend';
      reviewNote?: string;
    };

    const event = await decideEvent(
      eventId,
      decision,
      req.authUser.userId,
      req.ip ?? '',
      reviewNote,
    );

    if (!event) {
      res.status(404).json({
        error: { code: 'not_found', message: 'Event not found' },
      });
      return;
    }

    res.json({
      data: {
        id: event._id,
        title: event.title,
        status: event.status,
        reviewNote: event.reviewNote,
        message: `Event ${decision}`,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /api/v1/admin/orders — List all orders
// ---------------------------------------------------------------------------

export async function handleListAdminOrders(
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

    const query = req.query as unknown as {
      page?: string;
      limit?: string;
      status?: string;
      eventId?: string;
    };

    const filter = await buildOrderListFilter(query.status, query.eventId);
    const page = query.page ? parseInt(query.page, 10) : 1;
    const limit = query.limit ? parseInt(query.limit, 10) : 20;

    const { orders, total } = await listOrders(filter, page, limit);

    res.json({
      data: orders.map((o) => ({
        id: o._id,
        orderNumber: o.orderNumber,
        userId: o.userId,
        eventId: o.eventId,
        items: o.items,
        subtotalKobo: o.subtotalKobo,
        platformFeeKobo: o.platformFeeKobo,
        totalKobo: o.totalKobo,
        status: o.status,
        buyerEmail: o.buyerEmail,
        createdAt: o.createdAt,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /api/v1/admin/audit-logs — List audit logs
// ---------------------------------------------------------------------------

export async function handleListAuditLogs(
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

    const query = req.query as unknown as {
      page?: string;
      limit?: string;
      actorId?: string;
      action?: string;
    };

    const filter: Record<string, unknown> = {};
    if (query.actorId) filter.actorId = new Types.ObjectId(query.actorId);
    if (query.action) filter.action = query.action;

    const page = query.page ? parseInt(query.page, 10) : 1;
    const limit = query.limit ? parseInt(query.limit, 10) : 20;

    const { logs, total } = await getAuditLogs(filter, page, limit);

    res.json({
      data: logs.map((l) => ({
        id: l._id,
        actorId: l.actorId,
        action: l.action,
        entityType: l.entityType,
        entityId: l.entityId,
        before: l.before,
        after: l.after,
        ip: l.ip,
        createdAt: (l as any).createdAt,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Error handler for AdminError
// ---------------------------------------------------------------------------

export function adminErrorHandler(
  err: Error,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (err instanceof AdminError) {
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

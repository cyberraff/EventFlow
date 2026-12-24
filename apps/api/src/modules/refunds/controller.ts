/**
 * Refunds controller — HTTP layer only.
 * Parses request, calls service, sends response. No business logic here.
 */

import { Request, Response, NextFunction } from 'express';
import {
  requestRefund,
  decideRefund,
  listEventRefunds,
  getPendingRefunds,
  RefundError,
} from './service';
import { getRefundById } from './data';
import { canManageEvent, canManageEventAsOwner } from '../../utils/access';
import type { AuthenticatedRequest } from '../../middleware/auth';

// ---------------------------------------------------------------------------
// POST /orders/:id/refund-requests — Attendee request refund
// ---------------------------------------------------------------------------

export async function handleRequestRefund(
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

    const { orderId } = req.params;
    const { ticketIds, reason } = req.body;

    const refund = await requestRefund({
      orderId,
      userId: req.authUser.userId,
      ticketIds,
      reason,
    });

    res.status(201).json({
      data: {
        id: refund._id,
        orderId: refund.orderId,
        status: refund.status,
        amountKobo: refund.amountKobo,
        reason: refund.reason,
        requestedAt: refund.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /events/:id/refund-requests — Owner list refund requests
// ---------------------------------------------------------------------------

export async function handleListEventRefunds(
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

    const eventId = req.params.id || req.params.eventId;
    const page = req.query.page ? parseInt(String(req.query.page), 10) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 20;

    const access = await canManageEventAsOwner(eventId, req.authUser);
    if (!access.event) {
      res.status(404).json({
        error: { code: 'event_not_found', message: 'Event not found' },
      });
      return;
    }
    if (!access.allowed) {
      res.status(403).json({
        error: {
          code: 'forbidden',
          message: 'You are not authorized to view refunds for this event',
        },
      });
      return;
    }

    const { refunds, total } = await listEventRefunds(eventId, page, limit);

    res.json({
      data: refunds.map((r) => ({
        id: r._id,
        orderId: r.orderId,
        amountKobo: r.amountKobo,
        reason: r.reason,
        status: r.status,
        requestedBy: r.requestedBy,
        requestedAt: r.createdAt,
        decidedBy: r.decidedBy,
        decidedAt: r.decidedAt,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /refund-requests/:id/decision — Owner approve or reject
// ---------------------------------------------------------------------------

export async function handleDecideRefund(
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

    const { refundId } = req.params;
    const { decision, reason } = req.body;

    const existingRefund = await getRefundById(refundId);
    if (!existingRefund) {
      res.status(404).json({
        error: { code: 'refund_not_found', message: 'Refund request not found' },
      });
      return;
    }

    const access = await canManageEventAsOwner(existingRefund.eventId.toString(), req.authUser);
    if (!access.allowed) {
      res.status(403).json({
        error: { code: 'forbidden', message: 'You are not authorized to decide this refund' },
      });
      return;
    }

    const refund = await decideRefund({
      refundId,
      decision,
      decidedBy: req.authUser.userId,
      reason,
    });

    res.json({
      data: {
        id: refund._id,
        orderId: refund.orderId,
        status: refund.status,
        decidedBy: refund.decidedBy,
        decidedAt: refund.decidedAt,
        providerRefundId: refund.providerRefundId,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /refund-requests — List pending refunds (admin/organizer)
// ---------------------------------------------------------------------------

export async function handleListPendingRefunds(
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

    const refunds = await getPendingRefunds();

    res.json({
      data: refunds.map((r) => ({
        id: r._id,
        orderId: r.orderId,
        eventId: r.eventId,
        amountKobo: r.amountKobo,
        reason: r.reason,
        status: r.status,
        requestedBy: r.requestedBy,
        requestedAt: r.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Error handler for RefundError
// ---------------------------------------------------------------------------

export function refundErrorHandler(
  err: Error,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (err instanceof RefundError) {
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

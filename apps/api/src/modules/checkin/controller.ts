/**
 * Check-in controller — HTTP layer only.
 * Parses request, calls service, sends response. No business logic here.
 */

import { Request, Response, NextFunction } from 'express';
import { validateCheckin, getCheckinStats, CheckinError } from './service';
import { verifyQrPayload } from '../tickets/service';
import { canManageEvent } from '../../utils/access';
import { logger } from '../../config/logger';
import type { AuthenticatedRequest } from '../../middleware/auth';

// ---------------------------------------------------------------------------
// POST /events/:id/checkin — Validate a ticket
// ---------------------------------------------------------------------------

export async function handleValidateCheckin(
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

    const { eventId } = req.params;
    const { qrPayload, code } = req.body;

    const access = await canManageEvent(eventId, req.authUser);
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
          message: 'You are not authorized to check in for this event',
        },
      });
      return;
    }

    let ticketCode = code;

    if (qrPayload) {
      // Verify the QR signature before touching the database (reject forged / wrong-event payloads)
      const verified = verifyQrPayload(qrPayload, eventId);
      if (!verified) {
        logger.warn(
          { eventId, scannedBy: req.authUser.userId },
          'Rejected invalid or forged QR payload',
        );
        res.json({ data: { result: 'invalid' } });
        return;
      }
      ticketCode = verified.code;
    }

    if (!ticketCode) {
      res.status(400).json({
        error: { code: 'validation_error', message: 'Ticket code or QR payload is required' },
      });
      return;
    }

    const result = await validateCheckin({
      code: ticketCode,
      eventId,
      scannedBy: req.authUser.userId,
    });

    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /events/:id/checkin/stats — Check-in statistics (organizer/staff)
// ---------------------------------------------------------------------------

export async function handleGetCheckinStats(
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

    const { eventId } = req.params;

    const access = await canManageEvent(eventId, req.authUser);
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
          message: 'You are not authorized to view check-in stats for this event',
        },
      });
      return;
    }

    const stats = await getCheckinStats(eventId);

    res.json({ data: stats });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Error handler for CheckinError
// ---------------------------------------------------------------------------

export function checkinErrorHandler(
  err: Error,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (err instanceof CheckinError) {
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

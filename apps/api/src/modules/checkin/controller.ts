/**
 * Check-in controller — HTTP layer only.
 * Parses request, calls service, sends response. No business logic here.
 */

import { Request, Response, NextFunction } from 'express';
import { validateCheckin, getCheckinStats, CheckinError } from './service';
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

    // If QR payload provided, parse it to extract code (ticketId.code.signature)
    let ticketCode = code;
    if (qrPayload && !ticketCode) {
      const parts = qrPayload.split('.');
      if (parts.length >= 2) {
        ticketCode = parts[1]; // code is the second part
      }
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

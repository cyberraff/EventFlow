/**
 * Check-in controller — HTTP layer only.
 * Parses request, calls service, sends response. No business logic here.
 */

import { Request, Response, NextFunction } from 'express';
import { validateCheckin, getCheckinStats, CheckinError } from './service';
import { verifyQrPayload } from '../tickets/service';
import { canManageEvent, isEventOwner } from '../../utils/access';
import { logger } from '../../config/logger';
import type { AuthenticatedRequest } from '../../middleware/auth';
import { listAttendees, getAttendeesForExport } from './data';

// ---------------------------------------------------------------------------
// CSV escaping — formula-injection protection
// Cells starting with =, +, -, @, or tab are prefixed with a tab so Excel
// does not interpret them as formulas.
// ---------------------------------------------------------------------------

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+@]/.test(str) || str.startsWith('\t') || str.startsWith('-')) {
    return `\t${str}`;
  }
  return str;
}

function csvRow(values: unknown[]): string {
  return values
    .map((v) => {
      const cell = escapeCsvCell(v);
      // If the cell contains a comma, quote, or newline, wrap in quotes
      if (/[",\n\r]/.test(cell)) {
        return `"${cell.replace(/"/g, '""')}"`;
      }
      return cell;
    })
    .join(',');
}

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

    const eventId = req.params.id;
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

    const eventId = req.params.id;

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
// GET /events/:id/attendees — Attendee list (owner or staff, searchable, paginated)
// ---------------------------------------------------------------------------

export async function handleGetAttendees(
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

    const eventId = req.params.id;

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
          message: 'You are not authorized to view attendees for this event',
        },
      });
      return;
    }

    const page = req.query.page ? parseInt(String(req.query.page), 10) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 20;
    const search = req.query.search ? String(req.query.search) : undefined;

    const { attendees, total } = await listAttendees(eventId, page, limit, search);

    res.json({
      data: attendees,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /events/:id/attendees/export — CSV export (owner only)
// ---------------------------------------------------------------------------

export async function handleExportAttendees(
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

    const eventId = req.params.id;

    const access = await canManageEvent(eventId, req.authUser);
    if (!access.event) {
      res.status(404).json({
        error: { code: 'event_not_found', message: 'Event not found' },
      });
      return;
    }
    // Export is owner-only (not staff)
    if (!isEventOwner(access.event, req.authUser.userId) && !req.authUser.roles.includes('admin')) {
      res.status(403).json({
        error: {
          code: 'forbidden',
          message: 'Only the event owner can export attendees',
        },
      });
      return;
    }

    const attendees = await getAttendeesForExport(eventId);

    // Build CSV
    const headers = [
      'Ticket Code',
      'Ticket Status',
      'Order Number',
      'Order Status',
      'Attendee Name',
      'Attendee Email',
      'Ticket Type',
      'Price (Kobo)',
      'Checked In At',
    ];

    const rows = attendees.map((a) => [
      a.ticketCode,
      a.ticketStatus,
      a.orderNumber,
      a.orderStatus,
      a.userName,
      a.userEmail,
      a.ticketTypeName,
      a.priceKobo,
      a.checkedInAt ? new Date(a.checkedInAt).toISOString() : '',
    ]);

    const csvContent = [headers, ...rows].map((row) => csvRow(row)).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="event-${eventId}-attendees.csv"`);
    res.send(csvContent);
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

/**
 * Tickets controller — HTTP layer only.
 * Parses request, calls service, sends response. No business logic here.
 */

import { Request, Response, NextFunction } from 'express';
import { getTicketDetail, signQrPayload, TicketError } from './service';
import { isAdmin } from '../../utils/access';
import type { AuthenticatedRequest } from '../../middleware/auth';

// ---------------------------------------------------------------------------
// GET /tickets — My tickets (attendee)
// ---------------------------------------------------------------------------

export async function handleGetMyTickets(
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

    // TODO: Fetch tickets for user from tickets data layer
    res.json({ data: { tickets: [] } });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /tickets/:id/pdf — Download ticket PDF
// ---------------------------------------------------------------------------

export async function handleDownloadTicketPdf(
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

    const { id } = req.params;
    const ticket = await getTicketDetail(id);

    if (!ticket) {
      res.status(404).json({
        error: { code: 'not_found', message: 'Ticket not found' },
      });
      return;
    }

    const isOwner = ticket.ownerId.toString() === req.authUser.userId;
    if (!isOwner && !isAdmin(req.authUser)) {
      res.status(403).json({
        error: { code: 'forbidden', message: 'You do not have access to this ticket' },
      });
      return;
    }

    // TODO: Generate PDF with pdfkit and QR code
    // For now return ticket info with QR payload
    const qrPayload = signQrPayload(ticket._id.toString(), ticket.code, ticket.eventId.toString());

    res.json({
      data: {
        ticketId: ticket._id,
        code: ticket.code,
        status: ticket.status,
        qrPayload,
        // PDF download URL will be provided when pdf generation is implemented
        pdfUrl: null,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Error handler for TicketError
// ---------------------------------------------------------------------------

export function ticketErrorHandler(
  err: Error,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (err instanceof TicketError) {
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

/**
 * Tickets controller — HTTP layer only.
 * Parses request, calls service, sends response. No business logic here.
 */

import { Request, Response, NextFunction } from 'express';
import {
  getTicketByIdPopulated,
  issueTicketsForOrder,
  listTicketsForUser,
  signQrPayload,
  TicketError,
} from './service';
import { isAdmin } from '../../utils/access';
import type { AuthenticatedRequest } from '../../middleware/auth';
import QRCode from 'qrcode';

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

    const tickets = await listTicketsForUser(req.authUser.userId);

    res.json({ data: { tickets } });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /tickets/issue — Issue tickets for a paid order (internal/webhook)
// ---------------------------------------------------------------------------

export async function handleIssueTicketsForOrder(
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

    const { orderId } = req.body;

    if (!orderId) {
      res.status(400).json({
        error: { code: 'validation_error', message: 'orderId is required' },
      });
      return;
    }

    const tickets = await issueTicketsForOrder(orderId);

    res.status(201).json({
      data: {
        tickets: tickets.map((t) => ({
          _id: t._id,
          code: t.code,
          status: t.status,
        })),
        count: tickets.length,
      },
    });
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
    const ticket = await getTicketByIdPopulated(id);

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

    const event = ticket.eventId as any;
    const ticketType = ticket.ticketTypeId as any;
    const qrPayload = signQrPayload(ticket._id.toString(), ticket.code, ticket.eventId.toString());

    // Generate QR code image buffer
    const qrImageBuffer = await QRCode.toBuffer(qrPayload, {
      type: 'png',
      width: 300,
      margin: 2,
    });

    // Lazily import pdfkit to avoid ESM/CJS issues in test environments
    const PDFKit = (await import('pdfkit')).default;

    // Generate PDF
    const doc = new PDFKit({ size: 'A4', margin: 50 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="ticket-${ticket.code}.pdf"`);

    doc.pipe(res);

    // Header
    doc.fontSize(24).fillColor('#1a1a1a').text('EventFlow Ticket', { align: 'center' });
    doc.moveDown();

    // Event details
    doc
      .fontSize(16)
      .fillColor('#333333')
      .text(event.title || 'Event', { align: 'center' });
    doc
      .fontSize(12)
      .fillColor('#666666')
      .text(`${event.venue?.name || 'Venue'} - ${event.venue?.city || 'City'}`, {
        align: 'center',
      });
    doc
      .fontSize(10)
      .text(
        `${new Date(event.startsAt).toLocaleDateString()} - ${new Date(event.endsAt).toLocaleDateString()}`,
        { align: 'center' },
      );
    doc.moveDown();

    // Ticket details
    doc.fontSize(14).fillColor('#1a1a1a').text('Ticket Details', { align: 'left' });
    doc.fontSize(11).fillColor('#333333').text(`Ticket Code: ${ticket.code}`);
    doc.text(`Ticket Type: ${ticketType?.name || 'Standard'}`);
    doc.text(`Status: ${ticket.status}`);
    doc.text(`Order ID: ${ticket.orderId}`);
    doc.moveDown();

    // QR code
    doc.fontSize(14).fillColor('#1a1a1a').text('Scan to Check In', { align: 'left' });
    doc.image(qrImageBuffer, {
      fit: [200, 200],
      align: 'center',
      valign: 'center',
    });
    doc.moveDown();

    // Footer
    doc
      .fontSize(8)
      .fillColor('#999999')
      .text('This ticket is valid for one entry. Please present at check-in.', { align: 'center' });

    doc.end();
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

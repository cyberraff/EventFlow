/**
 * Tickets routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
import {
  handleGetMyTickets,
  handleIssueTicketsForOrder,
  handleDownloadTicketPdf,
  ticketErrorHandler,
} from './controller';
import { authenticate } from '../../middleware/auth';

const router = Router();

// --- Attendee routes (authenticated) ---

router.get('/', authenticate, handleGetMyTickets);

router.post('/issue', authenticate, handleIssueTicketsForOrder);

router.get('/:id/pdf', authenticate, handleDownloadTicketPdf);

// --- Tickets-specific error handler ---
router.use(ticketErrorHandler);

export default router;

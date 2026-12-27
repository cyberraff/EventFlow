/**
 * Tickets module public API.
 * Exports routes for mounting in the main Express app.
 */

import ticketsRoutes from './routes';

export { ticketsRoutes };
export type { TicketError } from './service';
export {
  issueTicketsForOrder,
  listTicketsForUser,
  signQrPayload,
  verifyQrPayload,
} from './service';

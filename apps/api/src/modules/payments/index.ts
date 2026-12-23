/**
 * Payments module public API.
 * Exports routes for mounting in the main Express app.
 */

import paymentsRoutes from './routes';

export { paymentsRoutes };
export type { PaymentError } from './service';

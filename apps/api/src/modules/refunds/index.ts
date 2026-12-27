/**
 * Refunds module public API.
 * Exports routes for mounting in the main Express app.
 */

import refundsRoutes from './routes';

export { refundsRoutes };
export type { RefundError } from './service';
export { processRefund } from './service';

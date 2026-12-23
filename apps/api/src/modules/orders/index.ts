/**
 * Orders module public API.
 * Exports routes for mounting in the main Express app.
 */

import ordersRoutes from './routes';

export { ordersRoutes };
export type { OrderError } from './service';

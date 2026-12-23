/**
 * Check-in module public API.
 * Exports routes for mounting in the main Express app.
 */

import checkinRoutes from './routes';

export { checkinRoutes };
export type { CheckinError } from './service';

/**
 * Analytics module public API.
 * Exports routes for mounting in the main Express app.
 */

import analyticsRoutes from './routes';

export { analyticsRoutes };
export type { AnalyticsError } from './service';

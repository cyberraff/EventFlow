/**
 * Admin module public API.
 * Exports routes for mounting in the main Express app.
 * Also exports logAuditAction for use by other modules.
 */

import adminRoutes from './routes';

export { adminRoutes };
export type { AdminError } from './service';
export { logAuditAction } from './service';

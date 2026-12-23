/**
 * Auth module public API.
 * Exports routes for mounting in the main Express app.
 */

import authRoutes from './routes';

export { authRoutes };
export type { AuthError } from './service';

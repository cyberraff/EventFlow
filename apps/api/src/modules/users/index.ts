/**
 * Users module public API.
 * Exports routes for mounting in the main Express app.
 */

import usersRoutes from './routes';

export { usersRoutes };
export type { UserError } from './service';

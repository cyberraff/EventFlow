/**
 * Events module public API.
 * Exports routes for mounting in the main Express app.
 */

import eventsRoutes from './routes';

export { eventsRoutes };
export { EventError, addStaff, removeStaff } from './service';

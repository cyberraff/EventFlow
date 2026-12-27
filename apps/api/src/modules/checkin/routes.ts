/**
 * Check-in routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
import { handleValidateCheckin, handleGetCheckinStats, checkinErrorHandler } from './controller';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import { checkinBodySchema } from '@eventflow/shared';

// mergeParams so the parent router's `:id` (event ID) is visible via req.params
const router = Router({ mergeParams: true });

// --- Staff/Organizer routes (authenticated) ---
// Mounted at /api/v1/events/:id/checkin in app.ts

router.post('/', authenticate, validate(checkinBodySchema, 'body'), handleValidateCheckin);

router.get('/stats', authenticate, handleGetCheckinStats);

// --- Check-in-specific error handler ---
router.use(checkinErrorHandler);

export default router;

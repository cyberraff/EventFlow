/**
 * Analytics routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
import { handleGetEventStats, analyticsErrorHandler } from './controller';
import { authenticate } from '../../middleware/auth';

const router = Router();

// --- Event stats (owner) ---
// GET /api/v1/events/:id/stats
router.get('/:id/stats', authenticate, handleGetEventStats);

// --- Analytics-specific error handler ---
router.use(analyticsErrorHandler);

export default router;

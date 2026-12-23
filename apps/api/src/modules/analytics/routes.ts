/**
 * Analytics routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
import {
  handleGetEventStats,
  handleGetOrganizerStats,
  handleGetAdminStats,
  analyticsErrorHandler,
} from './controller';
import { authenticate } from '../../middleware/auth';

const router = Router();

// --- Event stats (owner) ---
// GET /api/v1/events/:id/stats
router.get('/:id/stats', authenticate, handleGetEventStats);

// --- Organizer stats ---
// GET /api/v1/organizer/stats
router.get('/organizer/stats', authenticate, handleGetOrganizerStats);

// --- Admin stats ---
// GET /api/v1/admin/stats
router.get('/admin/stats', authenticate, handleGetAdminStats);

// --- Analytics-specific error handler ---
router.use(analyticsErrorHandler);

export default router;

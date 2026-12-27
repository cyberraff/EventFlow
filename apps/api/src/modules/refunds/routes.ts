/**
 * Refunds routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
import { handleDecideRefund, handleListPendingRefunds, refundErrorHandler } from './controller';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import { authorizeRoles } from '../../middleware/rbac';
import { z } from 'zod';

// Refund decision schema
const refundDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reason: z.string().max(1000, 'Reason must not exceed 1000 characters').optional(),
});

const router = Router();

// --- Admin/refund-requests routes ---
// POST /api/v1/refund-requests/:refundId/decision
router.post(
  '/:refundId/decision',
  authenticate,
  validate(refundDecisionSchema, 'body'),
  handleDecideRefund,
);

// GET /api/v1/refund-requests (pending) — admin only
router.get('/', authenticate, authorizeRoles('admin'), handleListPendingRefunds);

// --- Refunds-specific error handler ---
router.use(refundErrorHandler);

export default router;

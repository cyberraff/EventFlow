/**
 * Refunds routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
import {
  handleRequestRefund,
  handleListEventRefunds,
  handleDecideRefund,
  handleListPendingRefunds,
  refundErrorHandler,
} from './controller';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import { authorizeRoles } from '../../middleware/rbac';
import { z } from 'zod';

// Refund request schema
const refundRequestSchema = z.object({
  ticketIds: z
    .array(z.string().min(1, 'Ticket ID must not be empty'))
    .min(1, 'At least one ticket ID is required'),
  reason: z
    .string({ required_error: 'Reason is required' })
    .min(10, 'Reason must be at least 10 characters')
    .max(1000, 'Reason must not exceed 1000 characters'),
});

// Refund decision schema
const refundDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reason: z.string().max(1000, 'Reason must not exceed 1000 characters').optional(),
});

const router = Router();

// --- Attendee routes ---
// POST /api/v1/orders/:orderId/refund-requests
router.post(
  '/:orderId/refund-requests',
  authenticate,
  validate(refundRequestSchema, 'body'),
  handleRequestRefund,
);

// --- Owner routes ---
// GET /api/v1/events/:eventId/refund-requests
router.get('/:eventId/refund-requests', authenticate, handleListEventRefunds);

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

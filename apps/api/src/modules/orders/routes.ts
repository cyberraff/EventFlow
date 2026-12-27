/**
 * Orders routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
import {
  handleCreateOrder,
  handleListMyOrders,
  handleGetOrder,
  handleCancelOrder,
  orderErrorHandler,
} from './controller';
import { handleRequestRefund } from '../refunds/controller';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import { createOrderSchema } from '@eventflow/shared';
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

const router = Router();

// --- Attendee routes (authenticated) ---

router.post('/', authenticate, validate(createOrderSchema, 'body'), handleCreateOrder);

router.get('/', authenticate, handleListMyOrders);

router.get('/:id', authenticate, handleGetOrder);

router.post('/:id/cancel', authenticate, handleCancelOrder);

router.post(
  '/:orderId/refund-requests',
  authenticate,
  validate(refundRequestSchema, 'body'),
  handleRequestRefund,
);

// --- Payments routes (handled by payments module) ---
// POST /orders/:id/pay — initialized in payments module
// POST /webhooks/paystack — handled in payments module

// --- Orders-specific error handler ---
router.use(orderErrorHandler);

export default router;

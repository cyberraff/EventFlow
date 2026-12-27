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
import { createOrderSchema, refundRequestBodySchema } from '@eventflow/shared';

const router = Router();

// --- Attendee routes (authenticated) ---

router.post('/', authenticate, validate(createOrderSchema, 'body'), handleCreateOrder);

router.get('/', authenticate, handleListMyOrders);

router.get('/:id', authenticate, handleGetOrder);

router.post('/:id/cancel', authenticate, handleCancelOrder);

router.post(
  '/:orderId/refund-requests',
  authenticate,
  validate(refundRequestBodySchema, 'body'),
  handleRequestRefund,
);

// --- Payments routes (handled by payments module) ---
// POST /orders/:id/pay — initialized in payments module
// POST /webhooks/paystack — handled in payments module

// --- Orders-specific error handler ---
router.use(orderErrorHandler);

export default router;

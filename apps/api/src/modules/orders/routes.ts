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
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import { z } from 'zod';

// Order creation schema
const createOrderSchema = z.object({
  eventId: z
    .string({ required_error: 'Event ID is required' })
    .min(1, 'Event ID must not be empty'),
  items: z
    .array(
      z.object({
        ticketTypeId: z.string().min(1, 'Ticket type ID is required'),
        name: z.string().min(1, 'Name is required'),
        unitPriceKobo: z.number().int().nonnegative(),
        quantity: z.number().int().positive(),
      }),
    )
    .min(1, 'At least one ticket item is required'),
  buyerEmail: z
    .string({ required_error: 'Buyer email is required' })
    .email('Invalid buyer email address')
    .toLowerCase(),
});

const router = Router();

// --- Attendee routes (authenticated) ---

router.post('/', authenticate, validate(createOrderSchema, 'body'), handleCreateOrder);

router.get('/', authenticate, handleListMyOrders);

router.get('/:id', authenticate, handleGetOrder);

router.post('/:id/cancel', authenticate, handleCancelOrder);

// --- Payments routes (handled by payments module) ---
// POST /orders/:id/pay — initialized in payments module
// POST /webhooks/paystack — handled in payments module

// --- Orders-specific error handler ---
router.use(orderErrorHandler);

export default router;

/**
 * Zod validation schemas for Orders module.
 * Shared between API (server-side validation) and Web (client-side validation).
 */

import { z } from 'zod';
import { orderIdSchema } from './common';

// ---------------------------------------------------------------------------
// Common reusable schemas
// ---------------------------------------------------------------------------

export const orderNumberSchema = z
  .string({ required_error: 'Order number is required' })
  .min(1, 'Order number must not be empty');

// ---------------------------------------------------------------------------
// Create order / reserve tickets (POST /orders)
// ---------------------------------------------------------------------------

const orderItemSchema = z.object({
  ticketTypeId: z
    .string({ required_error: 'Ticket type ID is required' })
    .min(1, 'Ticket type ID must not be empty'),
  quantity: z
    .number({ required_error: 'Quantity is required' })
    .int('Quantity must be an integer')
    .positive('Quantity must be at least 1'),
});

export const createOrderSchema = z.object({
  eventId: z
    .string({ required_error: 'Event ID is required' })
    .min(1, 'Event ID must not be empty'),
  items: z
    .array(orderItemSchema)
    .min(1, 'At least one ticket item is required')
    .max(20, 'Maximum 20 ticket line items per order'),
  buyerEmail: z
    .string({ required_error: 'Buyer email is required' })
    .email('Invalid buyer email address')
    .toLowerCase(),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

// ---------------------------------------------------------------------------
// Initialize payment (POST /orders/:id/pay)
// ---------------------------------------------------------------------------

export const initPaymentSchema = z.object({
  orderId: orderIdSchema,
});

export type InitPaymentInput = z.infer<typeof initPaymentSchema>;

// ---------------------------------------------------------------------------
// Cancel pending order (POST /orders/:id/cancel)
// ---------------------------------------------------------------------------

export const cancelOrderSchema = z.object({
  orderId: orderIdSchema,
});

export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;

// ---------------------------------------------------------------------------
// Refund request (POST /orders/:id/refund-requests)
// ---------------------------------------------------------------------------

export const refundRequestSchema = z.object({
  orderId: orderIdSchema,
  reason: z
    .string({ required_error: 'Reason is required' })
    .min(10, 'Reason must be at least 10 characters')
    .max(1000, 'Reason must not exceed 1000 characters'),
  ticketIds: z
    .array(z.string().min(1, 'Ticket ID must not be empty'))
    .min(1, 'At least one ticket ID is required'),
});

export type RefundRequestInput = z.infer<typeof refundRequestSchema>;

// ---------------------------------------------------------------------------
// Refund request body validation (POST /orders/:id/refund-requests)
// orderId comes from route params, so body only validates ticketIds/reason
// ---------------------------------------------------------------------------

export const refundRequestBodySchema = refundRequestSchema.omit({ orderId: true });

export type RefundRequestBodyInput = z.infer<typeof refundRequestBodySchema>;

// ---------------------------------------------------------------------------
// Refund decision (POST /refund-requests/:id/decision)
// ---------------------------------------------------------------------------

export const refundDecisionSchema = z.object({
  refundRequestId: z
    .string({ required_error: 'Refund request ID is required' })
    .min(1, 'Refund request ID must not be empty'),
  decision: z.enum(['approve', 'reject']),
  reason: z.string().max(1000, 'Reason must not exceed 1000 characters').optional(),
});

export type RefundDecisionInput = z.infer<typeof refundDecisionSchema>;

// ---------------------------------------------------------------------------
// Refund decision body validation (POST /refund-requests/:id/decision)
// refundRequestId comes from route params, so body only validates decision/reason
// ---------------------------------------------------------------------------

export const refundDecisionBodySchema = refundDecisionSchema.omit({ refundRequestId: true });

export type RefundDecisionBodyInput = z.infer<typeof refundDecisionBodySchema>;

// ---------------------------------------------------------------------------
// Order list query (GET /orders)
// ---------------------------------------------------------------------------

export const orderListQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .refine((val) => val > 0, 'Page must be greater than 0'),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 20))
    .refine((val) => val > 0 && val <= 100, 'Limit must be between 1 and 100'),
  status: z
    .enum(['pending', 'paid', 'partially_refunded', 'refunded', 'expired', 'failed'])
    .optional(),
});

export type OrderListQuery = z.infer<typeof orderListQuerySchema>;

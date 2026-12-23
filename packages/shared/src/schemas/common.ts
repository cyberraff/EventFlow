/**
 * Common Zod schemas shared across domains.
 * Contains reusable error response shapes and primitive ID schemas.
 */

import { z } from 'zod';
import { ERROR_CODE } from '../constants';

// ---------------------------------------------------------------------------
// Shared ID schemas
// ---------------------------------------------------------------------------

export const eventIdSchema = z
  .string({ required_error: 'Event ID is required' })
  .min(1, 'Event ID must not be empty');

export const orderIdSchema = z
  .string({ required_error: 'Order ID is required' })
  .min(1, 'Order ID must not be empty');

export const ticketIdSchema = z
  .string({ required_error: 'Ticket ID is required' })
  .min(1, 'Ticket ID must not be empty');

export const staffIdSchema = z
  .string({ required_error: 'Staff ID is required' })
  .min(1, 'Staff ID must not be empty');

// ---------------------------------------------------------------------------
// Error response helper shape (matches API envelope)
// ---------------------------------------------------------------------------

export const validationErrorSchema = z.object({
  error: z.object({
    code: z.literal(ERROR_CODE.VALIDATION_ERROR),
    message: z.string(),
    details: z.array(
      z.object({
        path: z.array(z.string()),
        message: z.string(),
      }),
    ),
  }),
});

export type ValidationErrorOutput = z.infer<typeof validationErrorSchema>;

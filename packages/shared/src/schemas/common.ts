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
// Staff invite schema (POST /events/:id/staff)
// ---------------------------------------------------------------------------

export const staffInviteSchema = z
  .object({
    action: z.enum(['add', 'remove']).default('add'),
    userId: z.string().optional(),
    email: z.string().email('Invalid email address').optional(),
  })
  .refine((data) => (data.action === 'remove' ? !!data.userId : !!(data.userId || data.email)), {
    message: 'Either userId or email is required for add; userId is required for remove',
    path: ['userId'],
  });

export type StaffInviteInput = z.infer<typeof staffInviteSchema>;

// ---------------------------------------------------------------------------
// Attendee list query (GET /events/:id/attendees)
// ---------------------------------------------------------------------------

export const attendeeListQuerySchema = z.object({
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
  search: z.string().optional(),
});

export type AttendeeListQuery = z.infer<typeof attendeeListQuerySchema>;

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

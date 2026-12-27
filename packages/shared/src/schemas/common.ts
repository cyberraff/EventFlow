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
// Admin: list users query (GET /api/v1/admin/users)
// ---------------------------------------------------------------------------

export const adminUserListQuerySchema = z.object({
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
  role: z.enum(['attendee', 'organizer', 'admin']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
});

export type AdminUserListQuery = z.infer<typeof adminUserListQuerySchema>;

// ---------------------------------------------------------------------------
// Admin: update user status (PATCH /api/v1/admin/users/:id/status)
// ---------------------------------------------------------------------------

export const adminUpdateUserStatusSchema = z.object({
  status: z.enum(['active', 'suspended']),
});

export type AdminUpdateUserStatusInput = z.infer<typeof adminUpdateUserStatusSchema>;

// ---------------------------------------------------------------------------
// Admin: organizer decision (POST /api/v1/admin/organizers/:id/decision)
// ---------------------------------------------------------------------------

export const organizerDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reviewNote: z.string().max(1000).optional(),
  subaccountCode: z.string().optional(),
});

export type OrganizerDecisionInput = z.infer<typeof organizerDecisionSchema>;

// ---------------------------------------------------------------------------
// Admin: list events query (GET /api/v1/admin/events)
// ---------------------------------------------------------------------------

export const adminEventListQuerySchema = z.object({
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
    .enum(['draft', 'pending_review', 'published', 'ended', 'cancelled', 'suspended'])
    .optional(),
});

export type AdminEventListQuery = z.infer<typeof adminEventListQuerySchema>;

// ---------------------------------------------------------------------------
// Admin: event decision (POST /api/v1/admin/events/:id/decision)
// ---------------------------------------------------------------------------

export const eventDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject', 'suspend']),
  reviewNote: z.string().max(1000).optional(),
});

export type EventDecisionInput = z.infer<typeof eventDecisionSchema>;

// ---------------------------------------------------------------------------
// Admin: list orders query (GET /api/v1/admin/orders)
// ---------------------------------------------------------------------------

export const adminOrderListQuerySchema = z.object({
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
  eventId: z.string().optional(),
});

export type AdminOrderListQuery = z.infer<typeof adminOrderListQuerySchema>;

// ---------------------------------------------------------------------------
// Admin: audit log query (GET /api/v1/admin/audit-logs)
// ---------------------------------------------------------------------------

export const auditLogListQuerySchema = z.object({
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
  actorId: z.string().optional(),
  action: z.string().optional(),
});

export type AuditLogListQuery = z.infer<typeof auditLogListQuerySchema>;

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

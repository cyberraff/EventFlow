/**
 * Zod validation schemas for Tickets and Check-in module.
 * Shared between API (server-side validation) and Web (client-side validation).
 */

import { z } from 'zod';

// ---------------------------------------------------------------------------
// Common reusable schemas
// ---------------------------------------------------------------------------

export const ticketCodeSchema = z
  .string({ required_error: 'Ticket code is required' })
  .min(1, 'Ticket code must not be empty')
  .max(50, 'Ticket code must not exceed 50 characters');

// ---------------------------------------------------------------------------
// Check-in validation (POST /events/:id/checkin)
// Accepts either a QR payload (ticketId.code.signature) or a raw code.
// ---------------------------------------------------------------------------

export const checkinSchema = z
  .object({
    eventId: z
      .string({ required_error: 'Event ID is required' })
      .min(1, 'Event ID must not be empty'),
    // Either a full QR payload or a raw ticket code
    qrPayload: z.string().optional(),
    code: ticketCodeSchema.optional(),
  })
  .refine((data) => data.qrPayload || data.code, {
    message: 'Either qrPayload or code is required',
    path: ['qrPayload'],
  });

export type CheckinInput = z.infer<typeof checkinSchema>;

// ---------------------------------------------------------------------------
// Check-in body validation (POST /events/:id/checkin)
// eventId comes from route params, so body only validates qrPayload/code
// ---------------------------------------------------------------------------

export const checkinBodySchema = z
  .object({
    // Either a full QR payload or a raw ticket code
    qrPayload: z.string().optional(),
    code: ticketCodeSchema.optional(),
  })
  .refine((data) => data.qrPayload || data.code, {
    message: 'Either qrPayload or code is required',
    path: ['qrPayload'],
  });

export type CheckinBodyInput = z.infer<typeof checkinBodySchema>;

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
  ticketStatus: z.enum(['valid', 'used', 'cancelled', 'refunded']).optional(),
});

export type AttendeeListQuery = z.infer<typeof attendeeListQuerySchema>;

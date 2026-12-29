/**
 * Zod validation schemas for Events module.
 * Shared between API (server-side validation) and Web (client-side validation).
 */

import { z } from 'zod';
import { REFUND_POLICY_TYPE, DEFAULT_TIMEZONE } from '../constants';

// ---------------------------------------------------------------------------
// Common reusable schemas
// ---------------------------------------------------------------------------

export const slugSchema = z
  .string({ required_error: 'Slug is required' })
  .min(3, 'Slug must be at least 3 characters')
  .max(100, 'Slug must not exceed 100 characters')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase, alphanumeric, with hyphens only');

export const titleSchema = z
  .string({ required_error: 'Title is required' })
  .min(3, 'Title must be at least 3 characters')
  .max(200, 'Title must not exceed 200 characters');

export const descriptionSchema = z
  .string({ required_error: 'Description is required' })
  .min(10, 'Description must be at least 10 characters')
  .max(5000, 'Description must not exceed 5000 characters');

export const categorySchema = z
  .string({ required_error: 'Category is required' })
  .min(2, 'Category must be at least 2 characters')
  .max(50, 'Category must not exceed 50 characters');

export const citySchema = z
  .string({ required_error: 'City is required' })
  .min(2, 'City must be at least 2 characters')
  .max(100, 'City must not exceed 100 characters');

export const timezoneSchema = z
  .string()
  .default(DEFAULT_TIMEZONE)
  .refine((val) => {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: val });
      return true;
    } catch {
      return false;
    }
  }, 'Invalid timezone');

// ---------------------------------------------------------------------------
// Create draft event (POST /events)
// ---------------------------------------------------------------------------

const isoDateTimeSchema = z
  .string({ required_error: 'Datetime is required' })
  .refine(
    (val) => {
      // Accept datetime-local format (without seconds) and ISO 8601
      const trimmed = val.trim();
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}([+-]\d{2}:?\d{2}|Z)?$/.test(trimmed)) {
        return true;
      }
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
        return true;
      }
      return false;
    },
    { message: 'Must be a valid ISO 8601 datetime' },
  )
  .transform((val) => {
    const trimmed = val.trim();
    // Convert datetime-local format (without seconds) to ISO 8601
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
      return `${trimmed}:00`;
    }
    return trimmed;
  });

const createEventBaseSchema = z.object({
  title: titleSchema,
  description: descriptionSchema,
  category: categorySchema,
  venue: z.object({
    name: z.string().min(1, 'Venue name is required'),
    address: z.string().min(1, 'Venue address is required'),
    city: citySchema,
  }),
  startsAt: isoDateTimeSchema,
  endsAt: isoDateTimeSchema,
  timezone: timezoneSchema.default(DEFAULT_TIMEZONE),
  refundPolicy: z.object({
    type: z.enum([
      REFUND_POLICY_TYPE.NONE,
      REFUND_POLICY_TYPE.FULL_UNTIL,
      REFUND_POLICY_TYPE.ORGANIZER_DISCRETION,
    ]),
    daysBeforeEvent: z.number().int().nonnegative().optional(),
  }),
});

export const createEventSchema = createEventBaseSchema.refine(
  (data) => {
    if (!data.startsAt || !data.endsAt) return true; // Skip validation if either field is missing (partial update)
    return new Date(data.endsAt) > new Date(data.startsAt);
  },
  {
    message: 'End time must be after start time',
    path: ['endsAt'],
  },
);

export type CreateEventInput = z.infer<typeof createEventSchema>;

// ---------------------------------------------------------------------------
// Update event (PATCH /events/:id)
// ---------------------------------------------------------------------------

export const updateEventSchema = createEventBaseSchema.partial().refine(
  (data) => {
    if (!data.startsAt || !data.endsAt) return true; // Skip validation if either field is missing (partial update)
    return new Date(data.endsAt) > new Date(data.startsAt);
  },
  {
    message: 'End time must be after start time',
    path: ['endsAt'],
  },
);

export type UpdateEventInput = z.infer<typeof updateEventSchema>;

// ---------------------------------------------------------------------------
// Submit for review / publish (POST /events/:id/submit)
// ---------------------------------------------------------------------------

export const submitEventSchema = z.object({
  action: z.enum(['submit', 'publish']),
});

export type SubmitEventInput = z.infer<typeof submitEventSchema>;

// ---------------------------------------------------------------------------
// Ticket type schemas
// ---------------------------------------------------------------------------

export const ticketTypeBaseSchema = z.object({
  name: z
    .string({ required_error: 'Ticket type name is required' })
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name must not exceed 100 characters'),
  description: z
    .string({ required_error: 'Description is required' })
    .min(1, 'Description must not be empty')
    .max(1000, 'Description must not exceed 1000 characters'),
  priceKobo: z
    .number({ required_error: 'Price is required' })
    .int('Price must be an integer in kobo')
    .nonnegative('Price must not be negative'),
  capacity: z
    .number({ required_error: 'Capacity is required' })
    .int('Capacity must be an integer')
    .positive('Capacity must be positive'),
  maxPerOrder: z.number().int().positive().default(10),
  saleStartsAt: isoDateTimeSchema,
  saleEndsAt: isoDateTimeSchema,
  isHidden: z.boolean().default(false),
});

export const createTicketTypeSchema = ticketTypeBaseSchema.refine(
  (data) => {
    if (!data.saleStartsAt || !data.saleEndsAt) return true; // Skip validation if either field is missing (partial update)
    return new Date(data.saleEndsAt) > new Date(data.saleStartsAt);
  },
  {
    message: 'Sale end must be after sale start',
    path: ['saleEndsAt'],
  },
);

export type CreateTicketTypeInput = z.infer<typeof createTicketTypeSchema>;

export const updateTicketTypeSchema = ticketTypeBaseSchema.partial().refine(
  (data) => {
    if (!data.saleStartsAt || !data.saleEndsAt) return true; // Skip validation if either field is missing (partial update)
    return new Date(data.saleEndsAt) > new Date(data.saleStartsAt);
  },
  {
    message: 'Sale end must be after sale start',
    path: ['saleEndsAt'],
  },
);

export type UpdateTicketTypeInput = z.infer<typeof updateTicketTypeSchema>;

// ---------------------------------------------------------------------------
// Public event search / list query (GET /events)
// ---------------------------------------------------------------------------

export const eventListQuerySchema = z.object({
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
  city: z.string().optional(),
  category: z.string().optional(),
  dateFrom: z
    .string()
    .datetime({ message: 'dateFrom must be a valid ISO 8601 datetime' })
    .optional(),
  dateTo: z.string().datetime({ message: 'dateTo must be a valid ISO 8601 datetime' }).optional(),
  sortBy: z.enum(['startsAt', 'title']).default('startsAt'),
});

export type EventListQuery = z.infer<typeof eventListQuerySchema>;

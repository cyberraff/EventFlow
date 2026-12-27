/**
 * Unit tests for Events Zod schemas.
 * Tests validation rules for event creation, ticket types, etc.
 */

import {
  createEventSchema,
  submitEventSchema,
  createTicketTypeSchema,
  updateTicketTypeSchema,
  eventListQuerySchema,
  type CreateEventInput,
  type CreateTicketTypeInput,
} from '../schemas/events';

describe('Events Zod Schemas', () => {
  // ---------------------------------------------------------------------------
  // Create event schema
  // ---------------------------------------------------------------------------
  describe('createEventSchema', () => {
    const validInput: CreateEventInput = {
      title: 'Lagos Tech Conference 2026',
      description: 'A technology conference for developers in Lagos',
      category: 'technology',
      venue: {
        name: 'Tech Hub Lagos',
        address: '123 Allen Avenue',
        city: 'Lagos',
      },
      startsAt: '2027-01-15T09:00:00Z',
      endsAt: '2027-01-15T17:00:00Z',
      timezone: 'Africa/Lagos',
      refundPolicy: {
        type: 'full_until',
        daysBeforeEvent: 7,
      },
    };

    it('should accept valid event data', () => {
      const result = createEventSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should reject missing title', () => {
      const result = createEventSchema.safeParse({
        ...validInput,
        title: undefined,
      });
      expect(result.success).toBe(false);
    });

    it('should reject title shorter than 3 characters', () => {
      const result = createEventSchema.safeParse({
        ...validInput,
        title: 'Ab',
      });
      expect(result.success).toBe(false);
    });

    it('should reject missing venue', () => {
      const result = createEventSchema.safeParse({
        ...validInput,
        venue: undefined,
      });
      expect(result.success).toBe(false);
    });

    it('should reject end time before start time', () => {
      const result = createEventSchema.safeParse({
        ...validInput,
        startsAt: '2027-01-15T17:00:00Z',
        endsAt: '2027-01-15T09:00:00Z',
      });
      expect(result.success).toBe(false);
    });

    it('should reject invalid timezone', () => {
      const result = createEventSchema.safeParse({
        ...validInput,
        timezone: 'Invalid/Timezone',
      });
      expect(result.success).toBe(false);
    });

    it('should default timezone to Africa/Lagos', () => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { timezone, ...rest } = validInput;
      const result = createEventSchema.safeParse(rest);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.timezone).toBe('Africa/Lagos');
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Submit event schema
  // ---------------------------------------------------------------------------
  describe('submitEventSchema', () => {
    it('should accept submit action', () => {
      const result = submitEventSchema.safeParse({ action: 'submit' });
      expect(result.success).toBe(true);
    });

    it('should accept publish action', () => {
      const result = submitEventSchema.safeParse({ action: 'publish' });
      expect(result.success).toBe(true);
    });

    it('should reject invalid action', () => {
      const result = submitEventSchema.safeParse({ action: 'delete' });
      expect(result.success).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // Create ticket type schema
  // ---------------------------------------------------------------------------
  describe('createTicketTypeSchema', () => {
    const validInput: CreateTicketTypeInput = {
      name: 'Early Bird',
      description: 'Early bird ticket with discount',
      priceKobo: 500000,
      capacity: 100,
      maxPerOrder: 4,
      saleStartsAt: '2026-12-20T00:00:00Z',
      saleEndsAt: '2027-01-10T23:59:59Z',
      isHidden: false,
    };

    it('should accept valid ticket type data', () => {
      const result = createTicketTypeSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should reject negative price', () => {
      const result = createTicketTypeSchema.safeParse({
        ...validInput,
        priceKobo: -1000,
      });
      expect(result.success).toBe(false);
    });

    it('should accept zero price (free ticket)', () => {
      const result = createTicketTypeSchema.safeParse({
        ...validInput,
        priceKobo: 0,
      });
      expect(result.success).toBe(true);
    });

    it('should reject zero capacity', () => {
      const result = createTicketTypeSchema.safeParse({
        ...validInput,
        capacity: 0,
      });
      expect(result.success).toBe(false);
    });

    it('should reject sale end before sale start', () => {
      const result = createTicketTypeSchema.safeParse({
        ...validInput,
        saleStartsAt: '2027-01-10T23:59:59Z',
        saleEndsAt: '2026-12-20T00:00:00Z',
      });
      expect(result.success).toBe(false);
    });

    it('should default maxPerOrder to 10', () => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { maxPerOrder, ...rest } = validInput;
      const result = createTicketTypeSchema.safeParse(rest);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.maxPerOrder).toBe(10);
      }
    });

    it('should default isHidden to false', () => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { isHidden, ...rest } = validInput;
      const result = createTicketTypeSchema.safeParse(rest);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.isHidden).toBe(false);
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Update ticket type schema
  // ---------------------------------------------------------------------------
  describe('updateTicketTypeSchema', () => {
    it('should accept partial update', () => {
      const result = updateTicketTypeSchema.safeParse({
        priceKobo: 750000,
      });
      expect(result.success).toBe(true);
    });

    it('should accept empty update', () => {
      const result = updateTicketTypeSchema.safeParse({});
      expect(result.success).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // Event list query schema
  // ---------------------------------------------------------------------------
  describe('eventListQuerySchema', () => {
    it('should accept empty query', () => {
      const result = eventListQuerySchema.safeParse({});
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.page).toBe(1);
        expect(result.data.limit).toBe(20);
        expect(result.data.sortBy).toBe('startsAt');
      }
    });

    it('should accept valid query parameters', () => {
      const result = eventListQuerySchema.safeParse({
        page: '2',
        limit: '50',
        city: 'Lagos',
        category: 'technology',
        search: 'tech',
        sortBy: 'title',
      });
      expect(result.success).toBe(true);
    });

    it('should reject page less than 1', () => {
      const result = eventListQuerySchema.safeParse({
        page: '0',
      });
      expect(result.success).toBe(false);
    });

    it('should reject limit greater than 100', () => {
      const result = eventListQuerySchema.safeParse({
        limit: '101',
      });
      expect(result.success).toBe(false);
    });

    it('should reject invalid sortBy', () => {
      const result = eventListQuerySchema.safeParse({
        sortBy: 'invalid',
      });
      expect(result.success).toBe(false);
    });
  });
});

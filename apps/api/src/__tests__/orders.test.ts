/**
 * Integration tests for Orders & Inventory module.
 * Tests inventory reservation, concurrent purchase race conditions, order lifecycle.
 */

import request from 'supertest';
import { createApp } from '../app';
import { connectDB, disconnectDB } from '../config/db';
import { loadEnv } from '../config/env';
import { setupTestDB, teardownTestDB } from '../test/setup';
import { UserModel } from '../modules/auth/model';
import { EventModel } from '../modules/events/model';
import { TicketTypeModel } from '../modules/events/model';

describe('Orders & Inventory Module Integration Tests', () => {
  let app: ReturnType<typeof createApp>;
  let accessToken: string;
  let eventId: string;
  let ticketTypeId: string;

  beforeAll(async () => {
    await setupTestDB();
    loadEnv();
    app = createApp();
    await connectDB();
  });

  afterAll(async () => {
    await disconnectDB();
    await teardownTestDB();
  });

  beforeEach(async () => {
    // Clean up
    await UserModel.deleteMany({ email: /^test@/ });
    await UserModel.deleteMany({ email: /^org@/ });
    await EventModel.deleteMany({});
    await TicketTypeModel.deleteMany({});

    accessToken = await setupOrganizerAndEvent();
  });

  async function setupOrganizerAndEvent(): Promise<string> {
    // Register organizer
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Test Organizer',
      email: 'org@example.com',
      password: 'password123',
    });

    // If already exists (409), that's fine - we'll login anyway
    if (regRes.status === 409) {
      // User already exists, verify email directly in DB
      const user = await UserModel.findOne({ email: 'org@example.com' });
      if (user && !user.emailVerified) {
        user.emailVerified = true;
        await user.save();
      }
    } else {
      // New registration - verify email via token
      const token = regRes.body.data.verificationToken;
      await request(app).post('/api/v1/auth/verify-email').send({ token }).expect(200);
    }

    // Approve organizer via direct DB update
    const user = await UserModel.findOne({ email: 'org@example.com' });
    if (user) {
      user.organizerProfile = {
        businessName: 'Test Org',
        phone: '+1234567890',
        status: 'approved',
      };
      if (!user.roles.includes('organizer')) {
        user.roles.push('organizer');
      }
      await user.save();
    }

    // Login
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'org@example.com',
        password: 'password123',
      })
      .expect(200);

    const token = loginRes.body.data.accessToken;

    // Create event
    const eventRes = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Concurrency Test Event',
        description: 'Testing concurrent purchases',
        category: 'technology',
        venue: {
          name: 'Test Venue',
          address: '123 Test St',
          city: 'Test City',
        },
        startsAt: '2027-02-15T09:00:00Z',
        endsAt: '2027-02-15T17:00:00Z',
        refundPolicy: {
          type: 'none',
        },
      })
      .expect(201);

    eventId = eventRes.body.data._id;

    // Add ticket type with 10 capacity
    const ttRes = await request(app)
      .post(`/api/v1/events/${eventId}/ticket-types`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Standard',
        description: 'Standard ticket',
        priceKobo: 500000,
        capacity: 10,
        maxPerOrder: 9,
        saleStartsAt: '2026-12-20T00:00:00Z',
        saleEndsAt: '2027-02-10T23:59:59Z',
      })
      .expect(201);

    ticketTypeId = ttRes.body.data._id;

    // Publish event so orders are allowed
    await request(app)
      .post(`/api/v1/events/${eventId}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'publish' })
      .expect(200);

    return token;
  }

  // ---------------------------------------------------------------------------
  // Create order
  // ---------------------------------------------------------------------------
  describe('POST /orders', () => {
    it('should create a pending order and reserve inventory using server-side pricing', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          eventId,
          items: [
            {
              ticketTypeId,
              quantity: 2,
            },
          ],
          buyerEmail: 'buyer@example.com',
        })
        .expect(201);

      expect(res.body.data.status).toBe('pending');
      expect(res.body.data.totalKobo).toBe(1000000);
      expect(res.body.data.items[0].name).toBe('Standard');
      expect(res.body.data.items[0].unitPriceKobo).toBe(500000);
      expect(res.body.data.reservationExpiresAt).toBeDefined();
    });

    it('should ignore tampered client-supplied price and name', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          eventId,
          items: [
            {
              ticketTypeId,
              name: 'Fake Free Ticket',
              unitPriceKobo: 0,
              quantity: 2,
            },
          ],
          buyerEmail: 'attacker@example.com',
        })
        .expect(201);

      expect(res.body.data.totalKobo).toBe(1000000);
      expect(res.body.data.items[0].name).toBe('Standard');
      expect(res.body.data.items[0].unitPriceKobo).toBe(500000);
    });

    it('should reject orders for unpublished events', async () => {
      await EventModel.findByIdAndUpdate(eventId, { status: 'draft' });

      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          eventId,
          items: [{ ticketTypeId, quantity: 1 }],
          buyerEmail: 'buyer@example.com',
        })
        .expect(400);

      expect(res.body.error.code).toBe('event_not_published');
    });

    it('should reject exceeding maxPerOrder even across duplicate line items', async () => {
      await TicketTypeModel.findByIdAndUpdate(ticketTypeId, { maxPerOrder: 4 });

      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          eventId,
          items: [
            { ticketTypeId, quantity: 3 },
            { ticketTypeId, quantity: 2 },
          ],
          buyerEmail: 'buyer@example.com',
        })
        .expect(400);

      expect(res.body.error.code).toBe('max_per_order_exceeded');
    });

    it('should reject ticket type that does not belong to event', async () => {
      const otherEvent = await EventModel.create({
        title: 'Other Event',
        slug: `other-event-${Date.now()}`,
        description: 'Another event description',
        category: 'music',
        venue: { name: 'Other Venue', address: '1 St', city: 'Lagos' },
        startsAt: new Date('2027-03-01T10:00:00Z'),
        endsAt: new Date('2027-03-01T18:00:00Z'),
        timezone: 'Africa/Lagos',
        refundPolicy: { type: 'none' },
        status: 'published',
        organizerId: (await EventModel.findById(eventId))!.organizerId,
        staffIds: [],
      });

      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          eventId: otherEvent._id.toString(),
          items: [{ ticketTypeId, quantity: 1 }],
          buyerEmail: 'buyer@example.com',
        })
        .expect(400);

      expect(res.body.error.code).toBe('ticket_type_wrong_event');
    });

    it('should reject tickets outside their sale window', async () => {
      await TicketTypeModel.findByIdAndUpdate(ticketTypeId, {
        saleStartsAt: new Date('2027-01-10T00:00:00Z'),
        saleEndsAt: new Date('2027-02-10T00:00:00Z'),
      });

      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          eventId,
          items: [{ ticketTypeId, quantity: 1 }],
          buyerEmail: 'buyer@example.com',
        })
        .expect(400);

      expect(res.body.error.code).toBe('ticket_sale_closed');
    });

    it('should reject order with insufficient inventory', async () => {
      // First order takes 9 tickets
      await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          eventId,
          items: [
            {
              ticketTypeId,
              quantity: 9,
            },
          ],
          buyerEmail: 'buyer1@example.com',
        })
        .expect(201);

      // Second order tries to take 2 tickets (only 1 left)
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          eventId,
          items: [
            {
              ticketTypeId,
              quantity: 2,
            },
          ],
          buyerEmail: 'buyer2@example.com',
        })
        .expect(409);

      expect(res.body.error.code).toBe('insufficient_inventory');
    });
  });

  // ---------------------------------------------------------------------------
  // Concurrency test - THE CRITICAL TEST
  // ---------------------------------------------------------------------------
  describe('Concurrency - oversell prevention', () => {
    it('should handle 50 parallel purchases against 10 tickets - exactly 10 sold', async () => {
      // Reset ticket type to 10 capacity, 0 sold
      await TicketTypeModel.findByIdAndUpdate(ticketTypeId, {
        sold: 0,
        reserved: 0,
      });

      const NUM_CONCURRENT_PURCHASES = 50;
      const TICKETS_AVAILABLE = 10;

      // Launch 50 parallel purchase attempts, each for 1 ticket
      const purchasePromises = Array.from({ length: NUM_CONCURRENT_PURCHASES }, (_, i) =>
        request(app)
          .post('/api/v1/orders')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({
            eventId,
            items: [
              {
                ticketTypeId,
                quantity: 1,
              },
            ],
            buyerEmail: `buyer${i}@example.com`,
          }),
      );

      const results = await Promise.all(purchasePromises);

      const successful = results.filter((r) => r.status === 201).length;
      const failed = results.filter((r) => r.status === 409).length;

      console.log(`\nConcurrency test results:`);
      console.log(`  Total purchases attempted: ${NUM_CONCURRENT_PURCHASES}`);
      console.log(`  Successful purchases: ${successful}`);
      console.log(`  Failed purchases (insufficient inventory): ${failed}`);
      console.log(`  Total: ${successful + failed}`);

      // Exactly 10 tickets should be sold
      expect(successful).toBe(TICKETS_AVAILABLE);
      expect(failed).toBe(NUM_CONCURRENT_PURCHASES - TICKETS_AVAILABLE);
      expect(successful + failed).toBe(NUM_CONCURRENT_PURCHASES);

      // Verify ticket type reserved count matches
      const ticketType = await TicketTypeModel.findById(ticketTypeId);
      expect(ticketType!.reserved).toBe(TICKETS_AVAILABLE);
      expect(ticketType!.sold).toBe(0);
    });
  });

  // ---------------------------------------------------------------------------
  // Order lifecycle
  // ---------------------------------------------------------------------------
  describe('Order lifecycle', () => {
    it('should cancel pending order and release inventory', async () => {
      const orderRes = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          eventId,
          items: [
            {
              ticketTypeId,
              quantity: 3,
            },
          ],
          buyerEmail: 'buyer@example.com',
        })
        .expect(201);

      const orderId = orderRes.body.data.id;

      // Cancel the order
      await request(app)
        .post(`/api/v1/orders/${orderId}/cancel`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      // Verify inventory was released
      const ticketType = await TicketTypeModel.findById(ticketTypeId);
      expect(ticketType!.sold).toBe(0);
      expect(ticketType!.reserved).toBe(0);
    });
  });
});

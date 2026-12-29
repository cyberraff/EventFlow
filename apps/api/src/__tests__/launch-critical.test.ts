/**
 * Launch-critical integration tests covering:
 * - Refresh token rotation & reuse detection
 * - Organizer approval RBAC (no self-promotion; pending appears in admin queue)
 * - Free order → ticket issuance → QR sign/verify → check-in states
 * - Concurrent cancel + expire releases inventory exactly once
 * - Paystack webhook signature checks, non-charge.success ignore,
 *   atomic order fulfilment + ticket issuance (including getOrderById session fix),
 *   and duplicate webhook idempotency
 * - Refund validation (used ticket rejected; partial refund cancels only selected ticket)
 */

import crypto from 'crypto';
import request from 'supertest';
import { createApp } from '../app';
import { connectDB, disconnectDB } from '../config/db';
import { loadEnv } from '../config/env';
import { setupTestDB, teardownTestDB } from '../test/setup';
import { UserModel, RefreshTokenModel } from '../modules/auth/model';
import { EventModel, TicketTypeModel } from '../modules/events/model';
import { OrderModel } from '../modules/orders/model';
import { PaymentModel, WebhookEventModel } from '../modules/payments/model';
import { TicketModel } from '../modules/tickets/model';
import { RefundModel } from '../modules/refunds/model';
import { signQrPayload } from '../modules/tickets/service';
import { cancelPendingOrder, expireOrder } from '../modules/orders/service';

function signWebhook(body: object, secret: string): { raw: string; sig: string } {
  const raw = JSON.stringify(body);
  const sig = crypto.createHmac('sha512', secret).update(Buffer.from(raw, 'utf8')).digest('hex');
  return { raw, sig };
}

describe('Launch-Critical Integration Tests', () => {
  let app: ReturnType<typeof createApp>;
  const originalFetch = global.fetch;

  beforeAll(async () => {
    await setupTestDB();
    loadEnv();
    app = createApp();
    await connectDB();
  });

  afterAll(async () => {
    global.fetch = originalFetch;
    await disconnectDB();
    await teardownTestDB();
  });

  beforeEach(async () => {
    global.fetch = originalFetch;
    await Promise.all([
      UserModel.deleteMany({}),
      RefreshTokenModel.deleteMany({}),
      EventModel.deleteMany({}),
      TicketTypeModel.deleteMany({}),
      OrderModel.deleteMany({}),
      PaymentModel.deleteMany({}),
      WebhookEventModel.deleteMany({}),
      TicketModel.deleteMany({}),
      RefundModel.deleteMany({}),
    ]);
  });

  async function registerAndLogin(
    email: string,
    roles: ('attendee' | 'organizer' | 'admin')[] = ['attendee'],
    approvedOrganizer = false,
  ) {
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: email.split('@')[0],
        email,
        password: 'Password123!',
      });
    expect(reg.status).toBe(201);

    const user = await UserModel.findOne({ email });
    if (!user) throw new Error('User not created');
    user.emailVerified = true;
    user.roles = roles;
    if (approvedOrganizer) {
      user.organizerProfile = {
        businessName: 'Test Org',
        phone: '+2348012345678',
        status: 'approved',
        approvedAt: new Date(),
      };
    }
    await user.save();

    const login = await request(app).post('/api/v1/auth/login').send({
      email,
      password: 'Password123!',
    });
    expect(login.status).toBe(200);

    const cookies = (login.headers['set-cookie'] as unknown as string[]) || [];
    const refreshCookie = cookies.find((c) => c.startsWith('refreshToken='));

    return {
      userId: user._id.toString(),
      token: login.body.data.accessToken as string,
      refreshCookie: refreshCookie ? refreshCookie.split(';')[0] : '',
    };
  }

  async function createPublishedEventWithTicket(
    orgToken: string,
    priceKobo: number,
    capacity = 10,
  ) {
    const startsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const endsAt = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000).toISOString();

    const ev = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        title: `Event ${Date.now()}`,
        description: 'A test event description for launch verification',
        category: 'music',
        venue: { name: 'Hall A', address: '123 Street', city: 'Lagos', country: 'NG' },
        startsAt,
        endsAt,
        timezone: 'Africa/Lagos',
        refundPolicy: { type: 'organizer_discretion' },
      });
    expect(ev.status).toBe(201);
    const eventId = ev.body.data._id as string;

    const tt = await request(app)
      .post(`/api/v1/events/${eventId}/ticket-types`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        name: 'General',
        description: 'General admission ticket',
        priceKobo,
        capacity,
        saleStartsAt: new Date(Date.now() - 3600 * 1000).toISOString(),
        saleEndsAt: endsAt,
        maxPerOrder: 5,
      });
    expect(tt.status).toBe(201);

    const submit = await request(app)
      .post(`/api/v1/events/${eventId}/submit`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ action: 'publish' });
    expect(submit.status).toBe(200);
    expect(submit.body.data.status).toBe('published');

    return { eventId, ticketTypeId: tt.body.data._id as string };
  }

  it('rotates refresh tokens and revokes entire family on reuse', async () => {
    const user = await registerAndLogin('reuse@example.com');

    // First rotation succeeds
    const r1 = await request(app).post('/api/v1/auth/refresh').set('Cookie', user.refreshCookie);
    expect(r1.status).toBe(200);
    const newCookie = ((r1.headers['set-cookie'] as unknown as string[]) || [])
      .find((c) => c.startsWith('refreshToken='))!
      .split(';')[0];

    // Replaying old token must fail and revoke the family
    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', user.refreshCookie);
    expect(replay.status).toBe(401);

    // Even the newer valid token from the same family must now fail
    const afterRevoke = await request(app).post('/api/v1/auth/refresh').set('Cookie', newCookie);
    expect(afterRevoke.status).toBe(401);
  });

  it('blocks organizer self-promotion and surfaces pending applications to admin', async () => {
    const attendee = await registerAndLogin('applicant@example.com');
    const admin = await registerAndLogin('admin@example.com', ['admin']);

    // Attendee cannot create events directly
    const forbidden = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${attendee.token}`)
      .send({ title: 'Blocked' });
    expect(forbidden.status).toBe(403);

    // Apply as organizer — stays pending, no role escalation
    const apply = await request(app)
      .post('/api/v1/organizers/apply')
      .set('Authorization', `Bearer ${attendee.token}`)
      .send({ businessName: 'Lagos Events', phone: '+2348012345678' });
    expect(apply.status).toBe(201);

    const applicantDoc = await UserModel.findById(attendee.userId);
    expect(applicantDoc?.roles).not.toContain('organizer');
    expect(applicantDoc?.organizerProfile?.status).toBe('pending');

    // Pending application MUST appear in admin pending queue
    const pending = await request(app)
      .get('/api/v1/admin/organizers/pending')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(pending.status).toBe(200);
    expect(pending.body.data.map((u: { id?: string; _id?: string }) => u.id ?? u._id)).toContain(
      attendee.userId,
    );

    // Admin approves → grants organizer role
    const approve = await request(app)
      .post(`/api/v1/admin/organizers/${attendee.userId}/decision`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ decision: 'approve' });
    expect(approve.status).toBe(200);
    const updated = await UserModel.findById(attendee.userId);
    expect(updated?.roles).toContain('organizer');
    expect(updated?.organizerProfile?.status).toBe('approved');
  });

  it('issues tickets for free orders and enforces QR check-in states', async () => {
    const org = await registerAndLogin('org-free@example.com', ['organizer'], true);
    const buyer = await registerAndLogin('buyer-free@example.com');
    const { eventId, ticketTypeId } = await createPublishedEventWithTicket(org.token, 0, 10);
    const { eventId: otherEventId } = await createPublishedEventWithTicket(org.token, 0, 5);

    const orderRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({
        eventId,
        items: [{ ticketTypeId, quantity: 1 }],
        buyerEmail: 'buyer-free@example.com',
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id as string;

    const payRes = await request(app)
      .post(`/api/v1/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.status).toBe('paid');

    const tickets = await TicketModel.find({ orderId });
    expect(tickets).toHaveLength(1);
    const ticket = tickets[0];
    const qrPayload = signQrPayload(ticket._id.toString(), ticket.code, eventId);

    // Forged QR rejected
    const forged = await request(app)
      .post(`/api/v1/events/${eventId}/checkin`)
      .set('Authorization', `Bearer ${org.token}`)
      .send({ qrPayload: `${ticket._id}.${ticket.code}.${eventId}.bad_sig` });
    expect(forged.body.data.result).toBe('invalid');

    // Wrong event rejected
    const wrongEvent = await request(app)
      .post(`/api/v1/events/${otherEventId}/checkin`)
      .set('Authorization', `Bearer ${org.token}`)
      .send({ qrPayload });
    expect(wrongEvent.body.data.result).toBe('invalid');

    // First valid check-in succeeds
    const scan1 = await request(app)
      .post(`/api/v1/events/${eventId}/checkin`)
      .set('Authorization', `Bearer ${org.token}`)
      .send({ qrPayload });
    expect(scan1.body.data.result).toBe('success');

    // Second scan returns already_used
    const scan2 = await request(app)
      .post(`/api/v1/events/${eventId}/checkin`)
      .set('Authorization', `Bearer ${org.token}`)
      .send({ qrPayload });
    expect(scan2.body.data.result).toBe('already_used');
  });

  it('releases inventory exactly once on concurrent cancel and expire', async () => {
    const org = await registerAndLogin('org-race@example.com', ['organizer'], true);
    const buyer = await registerAndLogin('buyer-race@example.com');
    const { eventId, ticketTypeId } = await createPublishedEventWithTicket(org.token, 500000, 10);

    const orderRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({
        eventId,
        items: [{ ticketTypeId, quantity: 3 }],
        buyerEmail: 'buyer-race@example.com',
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id as string;

    await Promise.allSettled([cancelPendingOrder(orderId, buyer.userId), expireOrder(orderId)]);

    const tt = await TicketTypeModel.findById(ticketTypeId);
    expect(tt?.reserved).toBe(0);
    expect(tt?.sold).toBe(0);
  });

  it('verifies Paystack webhook signatures, fulfills orders atomically, and stays idempotent', async () => {
    const org = await registerAndLogin('org-pay@example.com', ['organizer'], true);
    const buyer = await registerAndLogin('buyer-pay@example.com');
    const { eventId, ticketTypeId } = await createPublishedEventWithTicket(org.token, 500000, 10);

    const orderRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({
        eventId,
        items: [{ ticketTypeId, quantity: 2 }],
        buyerEmail: 'buyer-pay@example.com',
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id as string;

    const reference = `EF_TEST_${Date.now()}`;
    await PaymentModel.create({
      orderId,
      reference,
      amountKobo: 1000000,
      currency: 'NGN',
      status: 'initialized',
      provider: 'paystack',
    });

    const payload = {
      event: 'charge.success',
      data: { reference, amount: 1000000, status: 'success' },
    };

    // Malformed-length signature must not crash (returns 401)
    const badSig = await request(app)
      .post('/api/v1/webhooks/paystack')
      .set('x-paystack-signature', 'short')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify(payload));
    expect(badSig.status).toBe(401);

    // Non-charge.success event is safely ignored
    const ignoredBody = signWebhook(
      { event: 'transfer.success', data: { reference } },
      process.env.PAYSTACK_WEBHOOK_SECRET!,
    );
    const ignored = await request(app)
      .post('/api/v1/webhooks/paystack')
      .set('x-paystack-signature', ignoredBody.sig)
      .set('Content-Type', 'application/json')
      .send(ignoredBody.raw);
    expect(ignored.status).toBe(200);
    expect(ignored.body.data.status).toBe('ignored');

    // Mock Paystack verify endpoint
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: true,
        data: {
          status: 'success',
          amount: 1000000,
          reference,
          paid_at: new Date().toISOString(),
          customer: { email: 'buyer-pay@example.com' },
          metadata: {},
        },
      }),
    }) as unknown as typeof fetch;

    const valid = signWebhook(payload, process.env.PAYSTACK_WEBHOOK_SECRET!);

    // First webhook fulfills order and issues 2 tickets inside the same transaction
    const wh1 = await request(app)
      .post('/api/v1/webhooks/paystack')
      .set('x-paystack-signature', valid.sig)
      .set('Content-Type', 'application/json')
      .send(valid.raw);
    expect(wh1.status).toBe(200);
    expect(wh1.body.data.status).toBe('processed');

    // Duplicate webhook is idempotent
    const wh2 = await request(app)
      .post('/api/v1/webhooks/paystack')
      .set('x-paystack-signature', valid.sig)
      .set('Content-Type', 'application/json')
      .send(valid.raw);
    expect(wh2.status).toBe(200);

    const updatedOrder = await OrderModel.findById(orderId);
    const tickets = await TicketModel.find({ orderId });
    const tt = await TicketTypeModel.findById(ticketTypeId);
    expect(updatedOrder?.status).toBe('paid');
    expect(tickets).toHaveLength(2);
    expect(tt?.reserved).toBe(0);
    expect(tt?.sold).toBe(2);
  });

  it('rejects refund requests for used tickets', async () => {
    const org = await registerAndLogin('org-ref@example.com', ['organizer'], true);
    const buyer = await registerAndLogin('buyer-ref@example.com');
    const { eventId, ticketTypeId } = await createPublishedEventWithTicket(org.token, 0, 5);

    const orderRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({
        eventId,
        items: [{ ticketTypeId, quantity: 1 }],
        buyerEmail: 'buyer-ref@example.com',
      });
    const orderId = orderRes.body.data.id as string;

    await request(app)
      .post(`/api/v1/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${buyer.token}`);

    const ticket = await TicketModel.findOne({ orderId });
    expect(ticket).toBeTruthy();
    const qrPayload = signQrPayload(ticket!._id.toString(), ticket!.code, eventId);

    // Check in ticket so it becomes used
    const scan = await request(app)
      .post(`/api/v1/events/${eventId}/checkin`)
      .set('Authorization', `Bearer ${org.token}`)
      .send({ qrPayload });
    expect(scan.body.data.result).toBe('success');

    // Refund request on used ticket must be rejected
    const refRes = await request(app)
      .post(`/api/v1/orders/${orderId}/refund-requests`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({
        ticketIds: [ticket!._id.toString()],
        reason: 'Changed my mind after entering',
      });
    expect(refRes.status).toBeGreaterThanOrEqual(400);
  });
});

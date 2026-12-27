/**
 * EventFlow Seed Script
 * Creates an admin, sample organizer, events, orders, and tickets for demos and tests.
 *
 * Usage:
 *   npm run seed          # Seed with demo data
 *   npm run seed:reset    # Drop all collections and re-seed
 */

import { loadEnv } from './config/env';
import { connectDB, disconnectDB } from './config/db';
import { logger } from './config/logger';
import { UserModel } from './modules/auth/model';
import { EventModel } from './modules/events/model';
import { TicketTypeModel } from './modules/events/model';
import { OrderModel } from './modules/orders/model';
import { TicketModel } from './modules/tickets/model';
import { hashPassword } from './modules/auth/crypto';
import { generateOrderNumber } from './modules/orders/data';
import { generateTicketCode } from './modules/tickets/service';
import { RESERVATION_WINDOW_MINUTES } from '@eventflow/shared';

async function dropCollections() {
  await UserModel.deleteMany({});
  await EventModel.deleteMany({});
  await TicketTypeModel.deleteMany({});
  await OrderModel.deleteMany({});
  await TicketModel.deleteMany({});
  logger.info('🗑️  All collections dropped');
}

async function seed(reset = false) {
  try {
    loadEnv();
    await connectDB();

    if (reset) {
      await dropCollections();
    }

    logger.info('🌱 Starting seed...');

    // -------------------------------------------------------
    // 1. Create admin user
    // -------------------------------------------------------
    let admin = await UserModel.findOne({ email: 'admin@eventflow.local' });
    if (!admin) {
      const passwordHash = await hashPassword('AdminPassword123!');
      admin = await UserModel.create({
        name: 'Platform Admin',
        email: 'admin@eventflow.local',
        passwordHash,
        roles: ['attendee', 'organizer', 'admin'],
        emailVerified: true,
        status: 'active',
      });
      logger.info('✅ Admin created: admin@eventflow.local / AdminPassword123!');
    } else {
      logger.info('ℹ️  Admin already exists');
    }

    // -------------------------------------------------------
    // 2. Create organizer
    // -------------------------------------------------------
    let organizer = await UserModel.findOne({ email: 'organizer@example.com' });
    if (!organizer) {
      const passwordHash = await hashPassword('OrganizerPassword123!');
      organizer = await UserModel.create({
        name: 'Jane Organizer',
        email: 'organizer@example.com',
        passwordHash,
        roles: ['attendee', 'organizer'],
        emailVerified: true,
        organizerProfile: {
          businessName: "Jane's Events Ltd",
          phone: '+2348012345678',
          status: 'approved',
          paystackSubaccountCode: 'ACCT_test_12345678',
        },
        status: 'active',
      });
      logger.info('✅ Organizer created: organizer@example.com / OrganizerPassword123!');
    } else {
      logger.info('ℹ️  Organizer already exists');
    }

    // -------------------------------------------------------
    // 3. Create sample attendee
    // -------------------------------------------------------
    let attendee = await UserModel.findOne({ email: 'attendee@example.com' });
    if (!attendee) {
      const passwordHash = await hashPassword('AttendeePassword123!');
      attendee = await UserModel.create({
        name: 'John Attendee',
        email: 'attendee@example.com',
        passwordHash,
        roles: ['attendee'],
        emailVerified: true,
        status: 'active',
      });
      logger.info('✅ Attendee created: attendee@example.com / AttendeePassword123!');
    } else {
      logger.info('ℹ️  Attendee already exists');
    }

    // -------------------------------------------------------
    // 4. Create sample events
    // -------------------------------------------------------
    const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days from now

    const eventData = [
      {
        title: 'Lagos Tech Conference 2026',
        description:
          "Nigeria's premier technology conference featuring talks on AI, fintech, and software development. Network with 500+ tech professionals.",
        category: 'technology',
        venue: {
          name: 'Tech Hub Lagos',
          address: '123 Allen Avenue, Ikeja',
          city: 'Lagos',
        },
        startsAt: new Date(futureDate.getFullYear(), futureDate.getMonth(), 15, 9, 0, 0),
        endsAt: new Date(futureDate.getFullYear(), futureDate.getMonth(), 15, 17, 0, 0),
        timezone: 'Africa/Lagos',
        refundPolicy: { type: 'full_until', daysBeforeEvent: 7 },
        status: 'published',
        publishedAt: new Date(),
        organizerId: organizer._id,
        staffIds: [],
      },
      {
        title: 'Lagos Music Festival 2026',
        description:
          'A day of live Afrobeats, hip-hop, and highlife music featuring top Nigerian and international artists.',
        category: 'music',
        venue: {
          name: 'Eko Atlantic City',
          address: 'Victoria Island',
          city: 'Lagos',
        },
        startsAt: new Date(futureDate.getFullYear(), futureDate.getMonth(), 20, 12, 0, 0),
        endsAt: new Date(futureDate.getFullYear(), futureDate.getMonth(), 20, 22, 0, 0),
        timezone: 'Africa/Lagos',
        refundPolicy: { type: 'organizer_discretion' },
        status: 'published',
        publishedAt: new Date(),
        organizerId: organizer._id,
        staffIds: [],
      },
      {
        title: 'Business Networking Mixer',
        description:
          'Connect with entrepreneurs, investors, and professionals across industries. Light refreshments served.',
        category: 'business',
        venue: {
          name: 'Co-Work Hub',
          address: '45 Adeola Odeku Street',
          city: 'Lagos',
        },
        startsAt: new Date(futureDate.getFullYear(), futureDate.getMonth() + 1, 5, 10, 0, 0),
        endsAt: new Date(futureDate.getFullYear(), futureDate.getMonth() + 1, 5, 14, 0, 0),
        timezone: 'Africa/Lagos',
        refundPolicy: { type: 'none' },
        status: 'published',
        publishedAt: new Date(),
        organizerId: organizer._id,
        staffIds: [],
      },
    ];

    const createdEvents: any[] = [];
    for (const evt of eventData) {
      let event = await EventModel.findOne({ title: evt.title });
      if (!event) {
        event = await EventModel.create({
          ...evt,
          slug: evt.title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, ''),
        });
        logger.info(`✅ Event created: ${event.title}`);
      } else {
        logger.info(`ℹ️  Event already exists: ${event.title}`);
      }
      createdEvents.push(event);
    }

    // -------------------------------------------------------
    // 5. Create ticket types for each event
    // -------------------------------------------------------
    for (const event of createdEvents) {
      const existingTypes = await TicketTypeModel.countDocuments({ eventId: event._id });
      if (existingTypes > 0) {
        logger.info(`ℹ️  Ticket types already exist for: ${event.title}`);
        continue;
      }

      const ticketTypes = [
        {
          eventId: event._id,
          name: 'Early Bird',
          description: 'Early bird ticket with discount',
          priceKobo: 500000, // ₦5,000
          capacity: 100,
          maxPerOrder: 4,
          saleStartsAt: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
          saleEndsAt: new Date(futureDate.getFullYear(), futureDate.getMonth(), 10, 23, 59, 59),
          isHidden: false,
          sold: 0,
          reserved: 0,
        },
        {
          eventId: event._id,
          name: 'VIP',
          description: 'VIP ticket with lounge access and complimentary drinks',
          priceKobo: 1500000, // ₦15,000
          capacity: 50,
          maxPerOrder: 2,
          saleStartsAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
          saleEndsAt: new Date(futureDate.getFullYear(), futureDate.getMonth(), 14, 23, 59, 59),
          isHidden: false,
          sold: 0,
          reserved: 0,
        },
        {
          eventId: event._id,
          name: 'Standard',
          description: 'Standard admission ticket',
          priceKobo: 1000000, // ₦10,000
          capacity: 200,
          maxPerOrder: 6,
          saleStartsAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
          saleEndsAt: new Date(futureDate.getFullYear(), futureDate.getMonth(), 14, 23, 59, 59),
          isHidden: false,
          sold: 0,
          reserved: 0,
        },
      ];

      for (const tt of ticketTypes) {
        await TicketTypeModel.create(tt);
      }
      logger.info(`✅ Ticket types created for: ${event.title}`);
    }

    // -------------------------------------------------------
    // 6. Create sample orders and tickets for demo
    // -------------------------------------------------------
    const firstEvent = createdEvents[0];
    const ticketTypes = await TicketTypeModel.find({ eventId: firstEvent._id });
    const standardType = ticketTypes.find((t: any) => t.name === 'Standard');

    if (standardType && standardType.sold === 0) {
      // Create a sample paid order
      const order = await OrderModel.create({
        orderNumber: generateOrderNumber(),
        userId: attendee._id,
        eventId: firstEvent._id,
        items: [
          {
            ticketTypeId: standardType._id,
            name: standardType.name,
            unitPriceKobo: standardType.priceKobo,
            quantity: 2,
          },
        ],
        subtotalKobo: standardType.priceKobo * 2,
        platformFeeKobo: Math.round((standardType.priceKobo * 2 * 5) / 100) + 100,
        totalKobo: standardType.priceKobo * 2,
        status: 'paid',
        reservationExpiresAt: new Date(Date.now() + RESERVATION_WINDOW_MINUTES * 60 * 1000),
        paystackReference: `evtflow_${generateOrderNumber()}_${Date.now()}`,
        paidAt: new Date(),
        buyerEmail: 'attendee@example.com',
      });

      // Increment sold on the ticket type
      await TicketTypeModel.findByIdAndUpdate(standardType._id, {
        $inc: { sold: 2 },
      });

      // Create matching Ticket documents so check-in/tickets pages work
      for (let i = 0; i < 2; i++) {
        await TicketModel.create({
          eventId: firstEvent._id,
          ticketTypeId: standardType._id,
          ownerId: attendee._id,
          code: await generateTicketCode(),
          status: 'valid',
        });
      }

      logger.info(`✅ Sample order created: ${order.orderNumber}`);
      logger.info(`✅ Ticket type sold incremented: ${standardType.name}`);
      logger.info(`✅ Sample tickets created for check-in`);
    }

    logger.info('✅ Seed complete!');
    logger.info('');
    logger.info('📋 Demo Accounts:');
    logger.info('   Admin:    admin@eventflow.local   / AdminPassword123!');
    logger.info('   Organizer: organizer@example.com / OrganizerPassword123!');
    logger.info('   Attendee:  attendee@example.com  / AttendeePassword123!');
  } catch (err) {
    logger.error('❌ Seed failed:', err);
    process.exit(1);
  } finally {
    await disconnectDB();
  }
}

const isReset = process.argv.includes('--reset');
seed(isReset);

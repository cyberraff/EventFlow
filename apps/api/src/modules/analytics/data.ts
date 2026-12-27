/**
 * Analytics module data access layer.
 * Analytics are computed on-the-fly from existing collections
 * (orders, tickets, events, users, refunds) rather than stored separately.
 */

import { OrderModel, type OrderDocument } from '../orders/model';
import { TicketModel, type TicketDocument } from '../tickets/model';
import { EventModel, type EventDocument } from '../events/model';
import { UserModel, type UserDocument } from '../auth/model';
import { RefundModel, type RefundDocument } from '../refunds/model';
import { Types } from 'mongoose';

// ---------------------------------------------------------------------------
// Order stats aggregation
// ---------------------------------------------------------------------------

const PAID_STATUSES = ['paid', 'partially_refunded', 'refunded'] as const;

export async function getOrderStatsByEvent(eventId: string): Promise<{
  totalOrders: number;
  totalOrdersPaid: number;
  subtotalKobo: number;
  platformFeeKobo: number;
  totalKobo: number;
  refundedKobo: number;
}> {
  const eventIdObj = new Types.ObjectId(eventId);

  const [orderStats] = (await OrderModel.aggregate([
    { $match: { eventId: eventIdObj, status: { $in: PAID_STATUSES } } },
    {
      $group: {
        _id: null,
        totalOrders: { $sum: 1 },
        totalOrdersPaid: {
          $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] },
        },
        subtotalKobo: { $sum: '$subtotalKobo' },
        platformFeeKobo: { $sum: '$platformFeeKobo' },
        totalKobo: { $sum: '$totalKobo' },
      },
    },
  ])) ?? [
    {
      _id: null,
      totalOrders: 0,
      totalOrdersPaid: 0,
      subtotalKobo: 0,
      platformFeeKobo: 0,
      totalKobo: 0,
    },
  ];

  const refundResult = await RefundModel.aggregate([
    { $match: { eventId: eventIdObj, status: 'completed' } },
    { $group: { _id: null, refundedKobo: { $sum: '$amountKobo' } } },
  ]);
  const refundedKobo = refundResult[0]?.refundedKobo ?? 0;

  return {
    totalOrders: orderStats.totalOrders,
    totalOrdersPaid: orderStats.totalOrdersPaid,
    subtotalKobo: orderStats.subtotalKobo,
    platformFeeKobo: orderStats.platformFeeKobo,
    totalKobo: orderStats.totalKobo,
    refundedKobo,
  };
}

export async function getOrderStatsByOrganizer(organizerId: string): Promise<{
  totalEvents: number;
  totalOrders: number;
  totalOrdersPaid: number;
  subtotalKobo: number;
  platformFeeKobo: number;
  totalKobo: number;
  netEarningsKobo: number;
  refundedKobo: number;
  ticketsSoldPerType: Array<{
    ticketTypeId: string;
    ticketTypeName: string;
    quantity: number;
    revenueKobo: number;
  }>;
  salesOverTime: Array<{
    date: string;
    revenueKobo: number;
    orders: number;
  }>;
}> {
  const organizerIdObj = new Types.ObjectId(organizerId);

  // Get all events for this organizer
  const events = await EventModel.find({ organizerId: organizerIdObj });
  const eventIds = events.map((e) => e._id);

  // Order stats aggregation — only paid/partially_refunded/refunded orders count for revenue
  const [orderStats] = (await OrderModel.aggregate([
    { $match: { eventId: { $in: eventIds }, status: { $in: PAID_STATUSES } } },
    {
      $group: {
        _id: null,
        totalOrders: { $sum: 1 },
        totalOrdersPaid: {
          $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] },
        },
        subtotalKobo: { $sum: '$subtotalKobo' },
        platformFeeKobo: { $sum: '$platformFeeKobo' },
        totalKobo: { $sum: '$totalKobo' },
      },
    },
  ])) ?? [
    {
      _id: null,
      totalOrders: 0,
      totalOrdersPaid: 0,
      subtotalKobo: 0,
      platformFeeKobo: 0,
      totalKobo: 0,
    },
  ];

  // Refunded kobo from completed refunds
  const refundResult = await RefundModel.aggregate([
    { $match: { eventId: { $in: eventIds }, status: 'completed' } },
    { $group: { _id: null, refundedKobo: { $sum: '$amountKobo' } } },
  ]);
  const refundedKobo = refundResult[0]?.refundedKobo ?? 0;

  const netEarningsKobo = orderStats.totalKobo - orderStats.platformFeeKobo - refundedKobo;

  // Tickets sold per type — from paid orders only, unwinding items array
  const ticketTypeStats = await OrderModel.aggregate([
    { $match: { eventId: { $in: eventIds }, status: 'paid' } },
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.ticketTypeId',
        ticketTypeName: { $first: '$items.name' },
        quantity: { $sum: '$items.quantity' },
        revenueKobo: {
          $sum: { $multiply: ['$items.unitPriceKobo', '$items.quantity'] },
        },
      },
    },
    {
      $project: {
        _id: 0,
        ticketTypeId: '$_id',
        ticketTypeName: 1,
        quantity: 1,
        revenueKobo: 1,
      },
    },
    { $sort: { revenueKobo: -1 } },
  ]);

  // Sales over time — group paid orders by UTC date
  const salesOverTime = await OrderModel.aggregate([
    { $match: { eventId: { $in: eventIds }, status: 'paid', paidAt: { $exists: true } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt' } },
        revenueKobo: { $sum: '$totalKobo' },
        orders: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    {
      $project: {
        _id: 0,
        date: '$_id',
        revenueKobo: 1,
        orders: 1,
      },
    },
  ]);

  return {
    totalEvents: events.length,
    totalOrders: orderStats.totalOrders,
    totalOrdersPaid: orderStats.totalOrdersPaid,
    subtotalKobo: orderStats.subtotalKobo,
    platformFeeKobo: orderStats.platformFeeKobo,
    totalKobo: orderStats.totalKobo,
    netEarningsKobo,
    refundedKobo,
    ticketsSoldPerType: ticketTypeStats,
    salesOverTime,
  };
}

export async function getCheckInStatsByEvent(eventId: string): Promise<{
  totalTickets: number;
  ticketsUsed: number;
  ticketsValid: number;
  ticketsCancelled: number;
  checkInRate: number;
}> {
  const tickets = await TicketModel.find({ eventId: new Types.ObjectId(eventId) });

  const ticketsUsed = tickets.filter((t) => t.status === 'used').length;
  const ticketsValid = tickets.filter((t) => t.status === 'valid').length;
  const ticketsCancelled = tickets.filter(
    (t) => t.status === 'cancelled' || t.status === 'refunded',
  ).length;
  const totalTickets = tickets.length;
  const checkInRate = totalTickets > 0 ? (ticketsUsed / totalTickets) * 100 : 0;

  return {
    totalTickets,
    ticketsUsed,
    ticketsValid,
    ticketsCancelled,
    checkInRate: Math.round(checkInRate * 100) / 100,
  };
}

// ---------------------------------------------------------------------------
// Platform-wide stats (admin)
// ---------------------------------------------------------------------------

export async function getPlatformStats(): Promise<{
  totalUsers: number;
  totalOrganizers: number;
  totalEvents: number;
  totalEventsPublished: number;
  totalOrders: number;
  totalOrdersPaid: number;
  subtotalKobo: number;
  platformFeeKobo: number;
  totalKobo: number;
  netEarningsKobo: number;
  totalRefundedKobo: number;
  pendingOrganizerApplications: number;
  pendingEventReviews: number;
  totalTransactions: number;
}> {
  const [totalUsers, totalOrganizers, totalEvents, totalEventsPublished] = await Promise.all([
    UserModel.countDocuments({}),
    UserModel.countDocuments({
      roles: 'organizer',
      'organizerProfile.status': 'approved',
    }),
    EventModel.countDocuments({}),
    EventModel.countDocuments({ status: 'published' }),
  ]);

  const pendingOrganizerApplications = await UserModel.countDocuments({
    roles: 'organizer',
    'organizerProfile.status': 'pending',
  });
  const pendingEventReviews = await EventModel.countDocuments({ status: 'pending_review' });

  // Order stats aggregation — only paid/partially_refunded/refunded orders count for revenue
  const [orderStats] = (await OrderModel.aggregate([
    { $match: { status: { $in: PAID_STATUSES } } },
    {
      $group: {
        _id: null,
        totalOrders: { $sum: 1 },
        totalOrdersPaid: {
          $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] },
        },
        subtotalKobo: { $sum: '$subtotalKobo' },
        platformFeeKobo: { $sum: '$platformFeeKobo' },
        totalKobo: { $sum: '$totalKobo' },
      },
    },
  ])) ?? [
    {
      _id: null,
      totalOrders: 0,
      totalOrdersPaid: 0,
      subtotalKobo: 0,
      platformFeeKobo: 0,
      totalKobo: 0,
    },
  ];

  // Completed refunds from Refund collection
  const refundResult = await RefundModel.aggregate([
    { $match: { status: 'completed' } },
    { $group: { _id: null, totalRefundedKobo: { $sum: '$amountKobo' } } },
  ]);
  const totalRefundedKobo = refundResult[0]?.totalRefundedKobo ?? 0;

  const netEarningsKobo = orderStats.totalKobo - orderStats.platformFeeKobo - totalRefundedKobo;

  return {
    totalUsers,
    totalOrganizers,
    totalEvents,
    totalEventsPublished,
    totalOrders: orderStats.totalOrders,
    totalOrdersPaid: orderStats.totalOrdersPaid,
    subtotalKobo: orderStats.subtotalKobo,
    platformFeeKobo: orderStats.platformFeeKobo,
    totalKobo: orderStats.totalKobo,
    netEarningsKobo,
    totalRefundedKobo,
    pendingOrganizerApplications,
    pendingEventReviews,
    totalTransactions: orderStats.totalOrders,
  };
}

export type { OrderDocument, TicketDocument, EventDocument, UserDocument, RefundDocument };

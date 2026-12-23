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

export async function getOrderStatsByEvent(eventId: string): Promise<{
  totalOrders: number;
  totalOrdersPaid: number;
  subtotalKobo: number;
  platformFeeKobo: number;
  totalKobo: number;
  refundedKobo: number;
}> {
  const match: Record<string, unknown> = {
    eventId: new Types.ObjectId(eventId),
  };

  const orders = await OrderModel.find(match);
  const paidOrders = orders.filter((o) => o.status === 'paid');
  const refundedOrders = orders.filter(
    (o) => o.status === 'refunded' || o.status === 'partially_refunded',
  );

  const subtotalKobo = orders.reduce((sum, o) => sum + o.subtotalKobo, 0);
  const platformFeeKobo = orders.reduce((sum, o) => sum + o.platformFeeKobo, 0);
  const totalKobo = orders.reduce((sum, o) => sum + o.totalKobo, 0);
  const refundedKobo = refundedOrders.reduce((sum, o) => sum + o.subtotalKobo, 0);

  return {
    totalOrders: orders.length,
    totalOrdersPaid: paidOrders.length,
    subtotalKobo,
    platformFeeKobo,
    totalKobo,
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
  // Get all events for this organizer
  const events = await EventModel.find({ organizerId: new Types.ObjectId(organizerId) });
  const eventIds = events.map((e) => e._id);

  // Get all orders for these events
  const orders = await OrderModel.find({
    eventId: { $in: eventIds },
  });
  const paidOrders = orders.filter((o) => o.status === 'paid');

  const subtotalKobo = orders.reduce((sum, o) => sum + o.subtotalKobo, 0);
  const platformFeeKobo = orders.reduce((sum, o) => sum + o.platformFeeKobo, 0);
  const totalKobo = orders.reduce((sum, o) => sum + o.totalKobo, 0);
  const refundedKobo = orders
    .filter((o) => o.status === 'refunded' || o.status === 'partially_refunded')
    .reduce((sum, o) => sum + o.subtotalKobo, 0);

  // Tickets sold per type
  const ticketTypeStats: Map<
    string,
    { ticketTypeName: string; quantity: number; revenueKobo: number }
  > = new Map();
  for (const order of paidOrders) {
    for (const item of order.items) {
      const existing = ticketTypeStats.get(item.ticketTypeId.toString());
      if (existing) {
        existing.quantity += item.quantity;
        existing.revenueKobo += item.unitPriceKobo * item.quantity;
      } else {
        ticketTypeStats.set(item.ticketTypeId.toString(), {
          ticketTypeName: item.name,
          quantity: item.quantity,
          revenueKobo: item.unitPriceKobo * item.quantity,
        });
      }
    }
  }

  const ticketsSoldPerType = Array.from(ticketTypeStats.entries()).map(([ticketTypeId, stats]) => ({
    ticketTypeId,
    ticketTypeName: stats.ticketTypeName,
    quantity: stats.quantity,
    revenueKobo: stats.revenueKobo,
  }));

  // Sales over time (group by date)
  const salesByDate: Map<string, { revenueKobo: number; orders: number }> = new Map();
  for (const order of paidOrders) {
    if (!order.paidAt) continue;
    const date = order.paidAt.toISOString().split('T')[0]; // YYYY-MM-DD
    const existing = salesByDate.get(date);
    if (existing) {
      existing.revenueKobo += order.totalKobo;
      existing.orders += 1;
    } else {
      salesByDate.set(date, { revenueKobo: order.totalKobo, orders: 1 });
    }
  }

  const salesOverTime = Array.from(salesByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => ({
      date,
      revenueKobo: stats.revenueKobo,
      orders: stats.orders,
    }));

  const netEarningsKobo = totalKobo - platformFeeKobo - refundedKobo;

  return {
    totalEvents: events.length,
    totalOrders: orders.length,
    totalOrdersPaid: paidOrders.length,
    subtotalKobo,
    platformFeeKobo,
    totalKobo,
    netEarningsKobo,
    refundedKobo,
    ticketsSoldPerType,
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
  const [users, organizers, events, orders, refunds] = await Promise.all([
    UserModel.find({}),
    UserModel.find({
      roles: 'organizer',
    }),
    EventModel.find({}),
    OrderModel.find({}),
    RefundModel.find({}),
  ]);

  const totalUsers = users.length;
  const totalOrganizers = organizers.filter(
    (u) => u.organizerProfile?.status === 'approved',
  ).length;
  const totalEvents = events.length;
  const totalEventsPublished = events.filter((e) => e.status === 'published').length;
  const totalOrders = orders.length;
  const totalOrdersPaid = orders.filter((o) => o.status === 'paid').length;

  const subtotalKobo = orders.reduce((sum, o) => sum + o.subtotalKobo, 0);
  const platformFeeKobo = orders.reduce((sum, o) => sum + o.platformFeeKobo, 0);
  const totalKobo = orders.reduce((sum, o) => sum + o.totalKobo, 0);
  const totalRefundedKobo = refunds
    .filter((r) => r.status === 'completed')
    .reduce((sum, r) => sum + r.amountKobo, 0);

  const netEarningsKobo = totalKobo - platformFeeKobo - totalRefundedKobo;

  const pendingOrganizerApplications = organizers.filter(
    (u) => u.organizerProfile?.status === 'pending',
  ).length;
  const pendingEventReviews = events.filter((e) => e.status === 'pending_review').length;

  return {
    totalUsers,
    totalOrganizers,
    totalEvents,
    totalEventsPublished,
    totalOrders,
    totalOrdersPaid,
    subtotalKobo,
    platformFeeKobo,
    totalKobo,
    netEarningsKobo,
    totalRefundedKobo,
    pendingOrganizerApplications,
    pendingEventReviews,
    totalTransactions: orders.length,
  };
}

export type { OrderDocument, TicketDocument, EventDocument, UserDocument, RefundDocument };

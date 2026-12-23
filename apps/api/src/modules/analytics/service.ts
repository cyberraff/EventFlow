/**
 * Analytics service — business logic layer.
 * No HTTP (req/res).
 * Computes dashboard stats from orders, tickets, events, users, and refunds.
 */

import {
  getOrderStatsByEvent,
  getOrderStatsByOrganizer,
  getCheckInStatsByEvent,
  getPlatformStats,
} from './data';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class AnalyticsError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400,
  ) {
    super(message);
    this.name = 'AnalyticsError';
  }
}

// ---------------------------------------------------------------------------
// Event stats (GET /events/:id/stats)
// ---------------------------------------------------------------------------

export async function getEventStats(
  eventId: string,
  organizerId: string,
): Promise<{
  event: {
    id: string;
    title: string;
    status: string;
    startsAt: Date;
  };
  orders: {
    totalOrders: number;
    totalOrdersPaid: number;
    subtotalKobo: number;
    platformFeeKobo: number;
    totalKobo: number;
    refundedKobo: number;
  };
  checkIn: {
    totalTickets: number;
    ticketsUsed: number;
    ticketsValid: number;
    ticketsCancelled: number;
    checkInRate: number;
  };
  netEarningsKobo: number;
}> {
  // Verify organizer owns this event
  const { EventModel } = await import('../events/model');
  const event = await EventModel.findById(eventId);
  if (!event) {
    throw new AnalyticsError('event_not_found', 'Event not found', 404);
  }
  if (event.organizerId.toString() !== organizerId) {
    throw new AnalyticsError('forbidden', 'You do not own this event', 403);
  }

  const orderStats = await getOrderStatsByEvent(eventId);
  const checkInStats = await getCheckInStatsByEvent(eventId);

  const netEarningsKobo =
    orderStats.totalKobo - orderStats.platformFeeKobo - orderStats.refundedKobo;

  return {
    event: {
      id: event._id.toString(),
      title: event.title,
      status: event.status,
      startsAt: event.startsAt,
    },
    orders: {
      totalOrders: orderStats.totalOrders,
      totalOrdersPaid: orderStats.totalOrdersPaid,
      subtotalKobo: orderStats.subtotalKobo,
      platformFeeKobo: orderStats.platformFeeKobo,
      totalKobo: orderStats.totalKobo,
      refundedKobo: orderStats.refundedKobo,
    },
    checkIn: {
      totalTickets: checkInStats.totalTickets,
      ticketsUsed: checkInStats.ticketsUsed,
      ticketsValid: checkInStats.ticketsValid,
      ticketsCancelled: checkInStats.ticketsCancelled,
      checkInRate: checkInStats.checkInRate,
    },
    netEarningsKobo,
  };
}

// ---------------------------------------------------------------------------
// Organizer stats (GET /organizer/stats)
// ---------------------------------------------------------------------------

export async function getOrganizerStats(organizerId: string): Promise<{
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
  return getOrderStatsByOrganizer(organizerId);
}

// ---------------------------------------------------------------------------
// Admin stats (GET /admin/stats)
// ---------------------------------------------------------------------------

export async function getAdminStats(): Promise<{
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
  return getPlatformStats();
}

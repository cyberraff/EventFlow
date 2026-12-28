export interface User {
  id: string;
  name: string;
  email: string;
  roles: string[];
  emailVerified?: boolean;
  organizerProfile?: OrganizerProfile;
  status?: string;
  createdAt?: string;
}

export interface OrganizerProfile {
  businessName?: string;
  phone?: string;
  status: string;
  paystackSubaccountCode?: string;
}

export interface Event {
  _id: string;
  organizerId: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  coverImage?: string;
  venue: {
    name: string;
    address: string;
    city: string;
  };
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: string;
  refundPolicy: {
    type: string;
    daysBeforeEvent?: number;
  };
  staffIds: string[];
  publishedAt?: string;
  ticketTypes?: TicketType[];
}

export interface TicketType {
  _id: string;
  eventId: string;
  name: string;
  description: string;
  priceKobo: number;
  capacity: number;
  sold: number;
  reserved: number;
  maxPerOrder: number;
  saleStartsAt: string;
  saleEndsAt: string;
  isHidden: boolean;
}

export interface OrderItem {
  ticketTypeId: string;
  name: string;
  unitPriceKobo: number;
  quantity: number;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: string;
  totalKobo: number;
  createdAt: string;
}

export interface OrderDetail {
  id: string;
  orderNumber: string;
  status: string;
  totalKobo: number;
  items: OrderItem[];
  reservationExpiresAt: string;
  paidAt?: string;
  buyerEmail: string;
}

export interface Ticket {
  _id: string;
  orderId: string;
  eventId: string;
  ticketTypeId: string;
  ownerId: string;
  code: string;
  status: string;
  usedAt?: string;
  usedBy?: string;
  holderName?: string;
  qrPayload?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CheckinResult {
  result: 'success' | 'already_used' | 'invalid' | 'wrong_event' | 'cancelled';
  ticketId?: string;
  ticketCode?: string;
}

export interface CheckinStats {
  total: number;
  success: number;
  alreadyUsed: number;
  invalid: number;
  wrongEvent: number;
  cancelled: number;
}

export interface EventStats {
  event: {
    id: string;
    title: string;
    status: string;
    startsAt: string;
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
}

export interface OrganizerStats {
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
}

export interface AdminStats {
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
}

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

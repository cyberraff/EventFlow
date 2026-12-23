/**
 * Shared TypeScript types for EventFlow.
 * Derived from Zod schemas where possible; standalone types for DB/domain models.
 */

import type {
  EventStatus,
  OrderStatus,
  TicketStatus,
  CheckinResult,
  RefundStatus,
  OrganizerProfileStatus,
  UserStatus,
  UserRole,
  RefundPolicyType,
  PaymentProvider,
  PaymentStatus,
  WebhookStatus,
  ErrorCode,
} from '../constants';

/**
 * Base entity fields present on every MongoDB document.
 */
export interface BaseEntity {
  _id: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Money is always stored as integers in kobo.
 */
export type Kobo = number;

/**
 * Pagination input.
 */
export interface PaginationInput {
  page?: number;
  limit?: number;
}

/**
 * Paginated response envelope (success: { data, meta? }).
 */
export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/**
 * API success envelope.
 */
export interface ApiSuccess<T> {
  data: T;
  meta?: Record<string, unknown>;
}

/**
 * API error envelope.
 */
export interface ApiError {
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown> | string[];
  };
}

/**
 * Auth: user roles stored on the user document.
 */
export interface UserRoles {
  attendee?: boolean;
  organizer?: boolean;
  admin?: boolean;
}

/**
 * Organizer profile embedded in the user document.
 */
export interface OrganizerProfile {
  businessName?: string;
  phone?: string;
  status: OrganizerProfileStatus;
  approvedBy?: string;
  approvedAt?: Date;
  paystackSubaccountCode?: string;
}

/**
 * User document shape (subset relevant to shared types).
 */
export interface User extends BaseEntity {
  name: string;
  email: string;
  passwordHash: string;
  roles: UserRole[];
  emailVerified: boolean;
  organizerProfile?: OrganizerProfile;
  status: UserStatus;
}

/**
 * Venue embedded in event document.
 */
export interface Venue {
  name: string;
  address: string;
  city: string;
  geo?: { type: 'Point'; coordinates: [number, number] }; // [longitude, latitude]
}

/**
 * Refund policy embedded in event document.
 */
export interface RefundPolicy {
  type: RefundPolicyType;
  daysBeforeEvent?: number;
}

/**
 * Event document shape.
 */
export interface Event extends BaseEntity {
  organizerId: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  coverImage?: string;
  venue: Venue;
  startsAt: Date;
  endsAt: Date;
  timezone: string;
  status: EventStatus;
  refundPolicy: RefundPolicy;
  staffIds: string[];
  reviewNote?: string;
  publishedAt?: Date;
  cancelledAt?: Date;
}

/**
 * Ticket type document shape.
 */
export interface TicketType extends BaseEntity {
  eventId: string;
  name: string;
  description: string;
  priceKobo: Kobo;
  capacity: number;
  sold: number;
  reserved: number;
  maxPerOrder: number;
  saleStartsAt: Date;
  saleEndsAt: Date;
  isHidden: boolean;
}

/**
 * Order item embedded in order document.
 */
export interface OrderItem {
  ticketTypeId: string;
  name: string;
  unitPriceKobo: Kobo;
  quantity: number;
}

/**
 * Order document shape.
 */
export interface Order extends BaseEntity {
  orderNumber: string;
  userId: string;
  eventId: string;
  items: OrderItem[];
  subtotalKobo: Kobo;
  platformFeeKobo: Kobo;
  totalKobo: Kobo;
  status: OrderStatus;
  reservationExpiresAt: Date;
  paystackReference?: string;
  paidAt?: Date;
  buyerEmail: string;
}

/**
 * Ticket document shape.
 */
export interface Ticket extends BaseEntity {
  orderId: string;
  eventId: string;
  ticketTypeId: string;
  ownerId: string;
  code: string;
  status: TicketStatus;
  usedAt?: Date;
  usedBy?: string;
  holderName?: string;
}

/**
 * Payment document shape.
 */
export interface Payment extends BaseEntity {
  orderId: string;
  provider: PaymentProvider;
  reference: string;
  amountKobo: Kobo;
  status: PaymentStatus;
  rawVerifyResponse?: Record<string, unknown>;
  paidAt?: Date;
}

/**
 * Refund document shape.
 */
export interface Refund extends BaseEntity {
  orderId: string;
  ticketIds: string[];
  amountKobo: Kobo;
  reason: string;
  requestedBy: string;
  status: RefundStatus;
  decidedBy?: string;
  providerRefundId?: string;
}

/**
 * Check-in log document shape.
 */
export interface CheckinLog extends BaseEntity {
  eventId: string;
  ticketId?: string;
  scannedBy: string;
  result: CheckinResult;
  scannedAt: Date;
}

/**
 * Audit log document shape.
 */
export interface AuditLog extends BaseEntity {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  ip: string;
}

/**
 * Webhook event document shape (idempotency).
 */
export interface WebhookEvent extends BaseEntity {
  provider: string;
  eventId?: string;
  compositeKey?: string;
  type: string;
  payload: Record<string, unknown>;
  processedAt?: Date;
  status: WebhookStatus;
}

/**
 * Notification document shape (optional in v1).
 */
export interface Notification extends BaseEntity {
  userId: string;
  type: string;
  payload: Record<string, unknown>;
  readAt?: Date;
}

/**
 * Refresh token document shape.
 */
export interface RefreshToken extends BaseEntity {
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt?: Date;
  replacedBy?: string;
  userAgent?: string;
  ip?: string;
}

/**
 * Auth token pair returned on login/refresh.
 */
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

/**
 * Authenticated request user (attached by auth middleware).
 */
export interface AuthUser {
  userId: string;
  email: string;
  roles: UserRole[];
}

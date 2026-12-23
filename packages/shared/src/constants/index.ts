/**
 * Shared constants for EventFlow.
 * All money is stored as integers in kobo. All timestamps are UTC.
 */

export const CURRENCY = 'NGN';
export const CURRENCY_SYMBOL = '₦';

/**
 * Platform fee: default 5% plus a flat amount (configurable).
 * Stored as kobo per order.
 */
export const PLATFORM_FEE_PERCENT = 5;
export const PLATFORM_FEE_FLAT_KOBO = 100; // ₦1.00

/**
 * Reservation window in minutes for inventory holds during checkout.
 */
export const RESERVATION_WINDOW_MINUTES = 10;

/**
 * Access token TTL: 15 minutes (in seconds).
 */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

/**
 * Refresh token TTL: 7 days (in seconds).
 */
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

/**
 * Password reset link expiry: 30 minutes (in seconds).
 */
export const PASSWORD_RESET_TTL_SECONDS = 30 * 60;

/**
 * Default timezone for events (Africa/Lagos).
 */
export const DEFAULT_TIMEZONE = 'Africa/Lagos';

/**
 * Event statuses per spec section 4.2.
 */
export const EVENT_STATUS = {
  DRAFT: 'draft',
  PENDING_REVIEW: 'pending_review',
  PUBLISHED: 'published',
  ENDED: 'ended',
  CANCELLED: 'cancelled',
  SUSPENDED: 'suspended',
} as const;

export type EventStatus = (typeof EVENT_STATUS)[keyof typeof EVENT_STATUS];

/**
 * Order statuses per spec section 4.4.
 */
export const ORDER_STATUS = {
  PENDING: 'pending',
  PAID: 'paid',
  PARTIALLY_REFUNDED: 'partially_refunded',
  REFUNDED: 'refunded',
  EXPIRED: 'expired',
  FAILED: 'failed',
} as const;

export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

/**
 * Ticket statuses per spec section 4.5.
 */
export const TICKET_STATUS = {
  VALID: 'valid',
  USED: 'used',
  CANCELLED: 'cancelled',
  REFUNDED: 'refunded',
} as const;

export type TicketStatus = (typeof TICKET_STATUS)[keyof typeof TICKET_STATUS];

/**
 * Check-in scan results per spec section 8.4.
 */
export const CHECKIN_RESULT = {
  SUCCESS: 'success',
  ALREADY_USED: 'already_used',
  INVALID: 'invalid',
  WRONG_EVENT: 'wrong_event',
  CANCELLED: 'cancelled',
} as const;

export type CheckinResult = (typeof CHECKIN_RESULT)[keyof typeof CHECKIN_RESULT];

/**
 * Refund statuses per spec section 7 (refunds collection).
 */
export const REFUND_STATUS = {
  REQUESTED: 'requested',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const;

export type RefundStatus = (typeof REFUND_STATUS)[keyof typeof REFUND_STATUS];

/**
 * Organizer profile statuses per spec section 7 (users collection).
 */
export const ORGANIZER_PROFILE_STATUS = {
  NONE: 'none',
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SUSPENDED: 'suspended',
} as const;

export type OrganizerProfileStatus =
  (typeof ORGANIZER_PROFILE_STATUS)[keyof typeof ORGANIZER_PROFILE_STATUS];

/**
 * User statuses per spec section 7.
 */
export const USER_STATUS = {
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
} as const;

export type UserStatus = (typeof USER_STATUS)[keyof typeof USER_STATUS];

/**
 * User roles per spec section 2.
 */
export const USER_ROLE = {
  ATTENDEE: 'attendee',
  ORGANIZER: 'organizer',
  ADMIN: 'admin',
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

/**
 * Refund policy types per spec section 4.6.
 */
export const REFUND_POLICY_TYPE = {
  NONE: 'none',
  FULL_UNTIL: 'full_until',
  ORGANIZER_DISCRETION: 'organizer_discretion',
} as const;

export type RefundPolicyType = (typeof REFUND_POLICY_TYPE)[keyof typeof REFUND_POLICY_TYPE];

/**
 * Payment provider per spec section 7 (payments collection).
 */
export const PAYMENT_PROVIDER = {
  PAYSTACK: 'paystack',
} as const;

export type PaymentProvider = (typeof PAYMENT_PROVIDER)[keyof typeof PAYMENT_PROVIDER];

/**
 * Payment statuses per spec section 7.
 */
export const PAYMENT_STATUS = {
  INITIALIZED: 'initialized',
  SUCCESS: 'success',
  FAILED: 'failed',
} as const;

export type PaymentStatus = (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS];

/**
 * Webhook event statuses per spec section 7.
 */
export const WEBHOOK_STATUS = {
  PENDING: 'pending',
  PROCESSED: 'processed',
  FAILED: 'failed',
} as const;

export type WebhookStatus = (typeof WEBHOOK_STATUS)[keyof typeof WEBHOOK_STATUS];

/**
 * API error codes used in the consistent error envelope:
 * { error: { code, message, details? } }
 */
export const ERROR_CODE = {
  VALIDATION_ERROR: 'validation_error',
  UNAUTHORIZED: 'unauthorized',
  FORBIDDEN: 'forbidden',
  NOT_FOUND: 'not_found',
  CONFLICT: 'conflict',
  TOO_MANY_REQUESTS: 'too_many_requests',
  INTERNAL_SERVER_ERROR: 'internal_server_error',
  PAYMENT_ERROR: 'payment_error',
  INVENTORY_ERROR: 'inventory_error',
  TICKET_ERROR: 'ticket_error',
  WEBHOOK_ERROR: 'webhook_error',
} as const;

export type ErrorCode = (typeof ERROR_CODE)[keyof typeof ERROR_CODE];

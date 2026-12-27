/**
 * Email job types and payloads for BullMQ queues.
 * Shared between the API (enqueuing) and the worker (processing).
 */

export type EmailJobType =
  | 'verification'
  | 'password_reset'
  | 'order_confirmation'
  | 'refund_update'
  | 'event_cancellation'
  | 'organizer_approval';

export interface EmailJobData {
  type: EmailJobType;
  to: string;
  // Verification
  verificationToken?: string;
  // Password reset
  resetToken?: string;
  // Order confirmation
  orderId?: string;
  orderNumber?: string;
  eventTitle?: string;
  ticketCount?: number;
  qrPayload?: string;
  ticketCodes?: string[];
  // Refund update
  refundId?: string;
  refundStatus?: string;
  refundAmountKobo?: number;
  // Event cancellation
  eventId?: string;
  eventSlug?: string;
  cancelledBy?: string;
  // Organizer approval
  organizerId?: string;
  organizerName?: string;
  status?: 'approved' | 'rejected';
  reviewNote?: string;
}

export interface EmailProvider {
  send(data: EmailJobData): Promise<{ messageId: string }>;
}

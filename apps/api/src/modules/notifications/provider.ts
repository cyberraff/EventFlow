/**
 * Email provider interface.
 * Mock provider for development/testing, Resend for production.
 * Follows the interface defined in emailTypes.ts.
 */

import type { EmailProvider, EmailJobData } from './emailTypes';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';

// ---------------------------------------------------------------------------
// Mock email provider (development / testing)
// ---------------------------------------------------------------------------

export class MockEmailProvider implements EmailProvider {
  async send(data: EmailJobData): Promise<{ messageId: string }> {
    const env = getEnv();
    logger.info(
      {
        event: 'email_sent_mock',
        type: data.type,
        to: data.to,
        messageId: `mock_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      },
      `Mock email: ${data.type} → ${data.to}`,
    );

    // In development, log the token so it can be used for testing without a real provider
    if (env.NODE_ENV !== 'production') {
      if (data.verificationToken) {
        logger.info(
          { email: data.to, token: data.verificationToken },
          'Mock email: verification token',
        );
      }
      if (data.resetToken) {
        logger.info({ email: data.to, token: data.resetToken }, 'Mock email: reset token');
      }
    }

    return { messageId: `mock_${Date.now()}` };
  }
}

// ---------------------------------------------------------------------------
// Resend email provider (production)
// ---------------------------------------------------------------------------

export class ResendEmailProvider implements EmailProvider {
  private apiKey: string;
  private from: string;

  constructor() {
    const env = getEnv();
    this.apiKey = env.RESEND_API_KEY ?? '';
    this.from = env.EMAIL_FROM ?? 'noreply@eventflow.local';
  }

  async send(data: EmailJobData): Promise<{ messageId: string }> {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.from,
        to: data.to,
        subject: this.subjectFor(data.type),
        html: this.htmlFor(data.type, data),
        text: this.textFor(data.type, data),
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Resend API error: ${res.status} ${body}`);
    }

    const result = await res.json();
    return { messageId: result.id };
  }

  private subjectFor(type: string): string {
    switch (type) {
      case 'verification':
        return 'Verify your email address';
      case 'password_reset':
        return 'Reset your password';
      case 'order_confirmation':
        return 'Your order confirmation';
      case 'refund_update':
        return 'Refund update';
      case 'event_cancellation':
        return 'Event cancelled';
      case 'organizer_approval':
        return 'Organizer application decision';
      default:
        return 'EventFlow notification';
    }
  }

  private htmlFor(type: string, data: EmailJobData): string {
    switch (type) {
      case 'verification':
        return `
          <h1>Verify your email</h1>
          <p>Click the link below to verify your email address:</p>
          <p><a href="${data.verificationToken}">Verify Email</a></p>
          <p>Token: ${data.verificationToken}</p>
        `;
      case 'password_reset':
        return `
          <h1>Reset your password</h1>
          <p>Use the token below to reset your password:</p>
          <p><code>${data.resetToken}</code></p>
        `;
      case 'order_confirmation':
        return `
          <h1>Order Confirmation</h1>
          <p>Order #${data.orderNumber} for ${data.eventTitle}</p>
          <p>Tickets: ${data.ticketCount}</p>
          <p>QR Payload: ${data.qrPayload}</p>
        `;
      case 'refund_update':
        return `<h1>Refund Update</h1><p>Refund ${data.refundId}: ${data.refundStatus}</p>`;
      case 'event_cancellation':
        return `<h1>Event Cancelled</h1><p>Event ${data.eventSlug} has been cancelled.</p>`;
      case 'organizer_approval':
        return `<h1>Organizer Application ${data.status}</h1><p>${data.reviewNote || ''}</p>`;
      default:
        return '<h1>EventFlow Notification</h1>';
    }
  }

  private textFor(type: string, data: EmailJobData): string {
    switch (type) {
      case 'verification':
        return `Verify your email. Token: ${data.verificationToken}`;
      case 'password_reset':
        return `Reset your password. Token: ${data.resetToken}`;
      case 'order_confirmation':
        return `Order #${data.orderNumber} for ${data.eventTitle}. Tickets: ${data.ticketCount}`;
      case 'refund_update':
        return `Refund ${data.refundId}: ${data.refundStatus}`;
      case 'event_cancellation':
        return `Event ${data.eventSlug} has been cancelled.`;
      case 'organizer_approval':
        return `Organizer application ${data.status}. ${data.reviewNote || ''}`;
      default:
        return 'EventFlow Notification';
    }
  }
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export function createEmailProvider(): EmailProvider {
  const env = getEnv();
  if (env.NODE_ENV === 'production' && env.RESEND_API_KEY) {
    return new ResendEmailProvider();
  }
  return new MockEmailProvider();
}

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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class ResendEmailProvider implements EmailProvider {
  private apiKey: string;
  private from: string;
  private webBaseUrl: string;

  constructor() {
    const env = getEnv();
    this.apiKey = env.RESEND_API_KEY ?? '';
    this.from = env.EMAIL_FROM ?? 'noreply@eventflow.local';
    this.webBaseUrl = env.WEB_BASE_URL.replace(/\/$/, '');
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
      case 'verification': {
        const url = `${this.webBaseUrl}/verify-email?token=${encodeURIComponent(data.verificationToken ?? '')}`;
        return `
          <h1>Verify your email</h1>
          <p>Click the link below to verify your email address:</p>
          <p><a href="${escapeHtml(url)}">Verify Email</a></p>
          <p>If the button does not work, copy this link into your browser:<br />${escapeHtml(url)}</p>
        `;
      }
      case 'password_reset': {
        const url = `${this.webBaseUrl}/reset-password?token=${encodeURIComponent(data.resetToken ?? '')}`;
        return `
          <h1>Reset your password</h1>
          <p>Click the link below to reset your password:</p>
          <p><a href="${escapeHtml(url)}">Reset Password</a></p>
          <p>If you did not request this, you can safely ignore this email.</p>
        `;
      }
      case 'order_confirmation': {
        const ticketsUrl = `${this.webBaseUrl}/tickets`;
        const codes = (data.ticketCodes ?? [])
          .map((c) => `<li><code>${escapeHtml(c)}</code></li>`)
          .join('');
        return `
          <h1>Order Confirmation</h1>
          <p>Order <strong>#${escapeHtml(data.orderNumber ?? '')}</strong> for <strong>${escapeHtml(data.eventTitle ?? '')}</strong> is confirmed.</p>
          <p>Tickets: ${data.ticketCount ?? 0}</p>
          ${codes ? `<ul>${codes}</ul>` : ''}
          <p><a href="${escapeHtml(ticketsUrl)}">View your tickets &amp; download PDF</a></p>
        `;
      }
      case 'refund_update':
        return `<h1>Refund Update</h1><p>Refund <code>${escapeHtml(data.refundId ?? '')}</code> status: <strong>${escapeHtml(data.refundStatus ?? '')}</strong>.</p>`;
      case 'event_cancellation':
        return `<h1>Event Cancelled</h1><p>The event <strong>${escapeHtml(data.eventSlug ?? '')}</strong> has been cancelled. Any eligible refund will be processed automatically.</p>`;
      case 'organizer_approval':
        return `<h1>Organizer Application ${escapeHtml(data.status ?? '')}</h1><p>${escapeHtml(data.reviewNote || '')}</p>`;
      default:
        return '<h1>EventFlow Notification</h1>';
    }
  }

  private textFor(type: string, data: EmailJobData): string {
    switch (type) {
      case 'verification':
        return `Verify your email: ${this.webBaseUrl}/verify-email?token=${encodeURIComponent(data.verificationToken ?? '')}`;
      case 'password_reset':
        return `Reset your password: ${this.webBaseUrl}/reset-password?token=${encodeURIComponent(data.resetToken ?? '')}`;
      case 'order_confirmation':
        return `Order #${data.orderNumber} for ${data.eventTitle}. Tickets: ${data.ticketCount}. View them at ${this.webBaseUrl}/tickets`;
      case 'refund_update':
        return `Refund ${data.refundId}: ${data.refundStatus}`;
      case 'event_cancellation':
        return `Event ${data.eventSlug} has been cancelled. Any eligible refund will be processed automatically.`;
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

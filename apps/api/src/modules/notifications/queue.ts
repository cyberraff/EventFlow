/**
 * BullMQ queue definitions.
 * Queues are created once and shared across the codebase.
 * Used by the API (enqueuing) and the worker (processing).
 */

import { Queue } from 'bullmq';
import { getRedis } from '../../config/redis';
import { logger } from '../../config/logger';
import type { EmailJobData } from './emailTypes';

// ---------------------------------------------------------------------------
// Queue names
// ---------------------------------------------------------------------------

export const QUEUE_NAMES = {
  EMAILS: 'emails',
  REFUNDS: 'refunds',
  EXPIRY: 'expiry',
} as const;

// ---------------------------------------------------------------------------
// Queue instances (created lazily on first access)
// ---------------------------------------------------------------------------

let emailsQueue: Queue | null = null;
let refundsQueue: Queue | null = null;
let expiryQueue: Queue | null = null;

function isTestEnv(): boolean {
  return process.env.NODE_ENV === 'test';
}

export function getEmailsQueue(): Queue {
  if (!emailsQueue) {
    emailsQueue = new Queue(QUEUE_NAMES.EMAILS, {
      connection: getRedis(),
      defaultJobOptions: {
        attempts: 4,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    });
  }
  return emailsQueue;
}

export function getRefundsQueue(): Queue {
  if (!refundsQueue) {
    refundsQueue = new Queue(QUEUE_NAMES.REFUNDS, {
      connection: getRedis(),
      defaultJobOptions: {
        attempts: 4,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    });
  }
  return refundsQueue;
}

export function getExpiryQueue(): Queue {
  if (!expiryQueue) {
    expiryQueue = new Queue(QUEUE_NAMES.EXPIRY, {
      connection: getRedis(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'fixed', delay: 30000 },
        removeOnComplete: 1000,
        removeOnFail: 500,
      },
    });
  }
  return expiryQueue;
}

// ---------------------------------------------------------------------------
// Enqueue helpers
// ---------------------------------------------------------------------------

/**
 * Enqueue an email job.
 * Jobs are processed by the emails worker in the worker process.
 */
export async function enqueueEmail(data: EmailJobData): Promise<void> {
  if (isTestEnv()) return;
  const queue = getEmailsQueue();
  await queue.add(data.type, data, {
    jobId: `email-${data.type}-${data.to}-${Date.now()}`.replace(/[^a-zA-Z0-9_-]/g, '-'),
  });
  logger.debug({ event: 'email_enqueued', type: data.type, to: data.to }, 'Email job enqueued');
}

/**
 * Enqueue a delayed expiry job for a pending order.
 * Delay is 10 minutes (RESERVATION_WINDOW_MINUTES).
 */
export async function enqueueOrderExpiry(orderId: string, delayMs: number): Promise<void> {
  if (isTestEnv()) return;
  const queue = getExpiryQueue();
  await queue.add(
    'expire_order',
    { orderId },
    {
      jobId: `expiry-${orderId}`.replace(/[^a-zA-Z0-9_-]/g, '-'),
      delay: delayMs,
      attempts: 3,
      backoff: { type: 'fixed', delay: 30000 },
    },
  );
  logger.debug({ event: 'expiry_enqueued', orderId, delayMs }, 'Order expiry job enqueued');
}

/**
 * Enqueue a refund job.
 */
export async function enqueueRefund(data: {
  refundId: string;
  orderId: string;
  amountKobo: number;
  ticketIds: string[];
}): Promise<void> {
  if (isTestEnv()) return;
  const queue = getRefundsQueue();
  await queue.add('process_refund', data, {
    jobId: `refund-${data.refundId}`.replace(/[^a-zA-Z0-9_-]/g, '-'),
    attempts: 4,
    backoff: { type: 'exponential', delay: 5000 },
  });
  logger.debug({ event: 'refund_enqueued', refundId: data.refundId }, 'Refund job enqueued');
}

/**
 * Gracefully close all queues (for shutdown).
 */
export async function closeQueues(): Promise<void> {
  const queues = [emailsQueue, refundsQueue, expiryQueue].filter(Boolean) as Queue[];
  await Promise.all(queues.map((q) => q.close()));
  emailsQueue = null;
  refundsQueue = null;
  expiryQueue = null;
  logger.info('Queues closed');
}

// ---------------------------------------------------------------------------
// Repeatable sweep job (safety net for missed expiry jobs)
// This is added by the worker process, not the API.
// ---------------------------------------------------------------------------

export async function addExpirySweepJob(queue: Queue): Promise<void> {
  // Run every 5 minutes as a safety net
  await queue.add(
    'expiry_sweep',
    {},
    {
      jobId: 'expiry_sweep',
      repeat: { every: 5 * 60 * 1000 },
    },
  );
  logger.info('Expiry sweep repeatable job added');
}

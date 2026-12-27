/**
 * EventFlow BullMQ worker entry point.
 * Runs background jobs: emails, refunds, expiry sweeps, etc.
 * Shares the same codebase as the API (modular monolith).
 */

import 'dotenv/config';
import { connectDB, disconnectDB } from './config/db';
import { connectRedis, disconnectRedis, getRedis } from './config/redis';
import { loadEnv } from './config/env';
import { logger } from './config/logger';
import { Worker } from 'bullmq';
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import type { Job } from 'bullmq';
import { sendEmailDirectly } from './modules/notifications/service';
import { closeQueues, addExpirySweepJob, getExpiryQueue } from './modules/notifications/queue';
import { expireOrder } from './modules/orders/service';
import { processRefund } from './modules/refunds';
import type { EmailJobData } from './modules/notifications/emailTypes';

// ---------------------------------------------------------------------------
// Job processors
// ---------------------------------------------------------------------------

async function processEmailJob(job: Job<EmailJobData>): Promise<void> {
  const { data } = job;
  await sendEmailDirectly(data);
  logger.info({ jobId: job.id, type: data.type, to: data.to }, 'Email job processed');
}

async function processRefundJob(job: Job): Promise<void> {
  const { refundId } = job.data as { refundId: string };
  await processRefund(refundId);
  logger.info({ jobId: job.id, refundId }, 'Refund job processed');
}

async function processExpiryJob(job: Job): Promise<void> {
  const { orderId } = job.data as { orderId: string };
  await expireOrder(orderId);
  logger.info({ jobId: job.id, orderId }, 'Expiry job processed');
}

async function processExpirySweepJob(): Promise<void> {
  // Import dynamically to avoid circular dependency
  const { listExpiredOrders } = await import('./modules/orders/service');
  const expired = await listExpiredOrders();
  logger.info({ count: expired.length }, 'Expiry sweep found expired orders');
  for (const order of expired) {
    await expireOrder(order._id.toString());
  }
}

// ---------------------------------------------------------------------------
// Worker bootstrap
// ---------------------------------------------------------------------------

async function bootstrap() {
  try {
    const env = loadEnv();
    logger.info({ env: env.NODE_ENV }, '🚀 EventFlow Worker booting');

    await connectDB();
    await connectRedis();

    const redis = getRedis();

    // --- Email worker ---
    new Worker('emails', processEmailJob, { connection: redis });

    // --- Refund worker ---
    new Worker('refunds', processRefundJob, { connection: redis });

    // --- Expiry worker ---
    new Worker('expiry', processExpiryJob, { connection: redis });

    // Add repeatable expiry sweep job as safety net for missed jobs
    const expiryQueue = getExpiryQueue();
    await addExpirySweepJob(expiryQueue);

    // Also register a sweep processor on the expiry queue
    new Worker(
      'expiry',
      async (job: Job) => {
        if (job.name === 'expiry_sweep') {
          await processExpirySweepJob();
        } else {
          await processExpiryJob(job);
        }
      },
      { connection: redis },
    );

    logger.info('✅ EventFlow Worker started');
  } catch (err) {
    logger.error({ err }, '❌ Failed to bootstrap worker');
    process.exit(1);
  }
}

async function shutdown(signal: string) {
  logger.info({ signal }, '🛑 Worker shutting down...');
  try {
    await closeQueues();
    await disconnectDB();
    await disconnectRedis();
    logger.info('✅ Worker graceful shutdown complete');
    process.exit(0);
  } catch (err) {
    logger.error({ err }, '❌ Error during worker shutdown');
    process.exit(1);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('uncaughtException', (err) => {
  logger.error({ err }, '❌ Worker uncaught exception');
  process.exit(1);
});
process.on('unhandledRejection', (err) => {
  logger.error({ err }, '❌ Worker unhandled rejection');
  process.exit(1);
});

bootstrap();

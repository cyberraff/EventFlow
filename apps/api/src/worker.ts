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

async function bootstrap() {
  try {
    const env = loadEnv();
    logger.info({ env: env.NODE_ENV }, '🚀 EventFlow Worker booting');

    await connectDB();
    await connectRedis();

    const redis = getRedis();

    // --- Job processors (stubs — implemented per module in later steps) ---
    // Email jobs
    new Worker(
      'emails',
      async (job) => {
        logger.info({ jobId: job.id, name: job.name }, 'Processing email job');
        // Implemented in notifications module
      },
      { connection: redis },
    );

    // Refund jobs
    new Worker(
      'refunds',
      async (job) => {
        logger.info({ jobId: job.id, name: job.name }, 'Processing refund job');
        // Implemented in refunds module
      },
      { connection: redis },
    );

    // Order expiry jobs (release inventory)
    new Worker(
      'expiry',
      async (job) => {
        logger.info({ jobId: job.id, name: job.name }, 'Processing expiry job');
        // Implemented in orders/inventory module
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

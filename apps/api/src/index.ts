/**
 * EventFlow API server entry point.
 * Bootstrap order: load env → connect DB → connect Redis → create app → listen.
 * Graceful shutdown on SIGTERM/SIGINT.
 */

import 'dotenv/config';
import { loadEnv } from './config/env';
import { connectDB, disconnectDB } from './config/db';
import { connectRedis, disconnectRedis } from './config/redis';
import { createApp } from './app';
import { logger } from './config/logger';

let server: ReturnType<typeof createApp> extends never ? never : any;

async function bootstrap() {
  try {
    // 1. Load and validate environment (exits on failure)
    const env = loadEnv();
    logger.info({ env: env.NODE_ENV, port: env.PORT }, '🚀 EventFlow API booting');

    // 2. Connect MongoDB (replica set required for transactions)
    await connectDB();

    // 3. Connect Redis (BullMQ + cache)
    await connectRedis();

    // 4. Create Express app
    const app = createApp();

    // 5. Start listening
    server = app.listen(env.PORT, () => {
      logger.info(
        { port: env.PORT, env: env.NODE_ENV },
        `✅ EventFlow API listening on port ${env.PORT}`,
      );
    });
  } catch (err) {
    logger.error({ err }, '❌ Failed to bootstrap API');
    process.exit(1);
  }
}

// Graceful shutdown
async function shutdown(signal: string) {
  logger.info({ signal }, '🛑 Shutting down...');
  try {
    server?.close(() => logger.info('HTTP server closed'));
    await disconnectDB();
    await disconnectRedis();
    logger.info('✅ Graceful shutdown complete');
    process.exit(0);
  } catch (err) {
    logger.error({ err }, '❌ Error during shutdown');
    process.exit(1);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('uncaughtException', (err) => {
  logger.error({ err }, '❌ Uncaught exception');
  process.exit(1);
});
process.on('unhandledRejection', (err) => {
  logger.error({ err }, '❌ Unhandled rejection');
  process.exit(1);
});

bootstrap();

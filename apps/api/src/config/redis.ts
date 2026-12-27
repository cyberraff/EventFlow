/**
 * Redis client (ioredis) for BullMQ queues and caching.
 * Created once at boot; closed on graceful shutdown.
 */

import IORedis from 'ioredis';
import { getEnv } from './env';
import { logger } from './logger';

let redisClient: IORedis | null = null;

export function getRedis(): IORedis {
  if (!redisClient) {
    const { REDIS_URL } = getEnv();
    redisClient = new IORedis(REDIS_URL, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });
    redisClient.on('error', (err) => {
      logger.error({ err }, '❌ Redis client error');
    });
    redisClient.on('connect', () => {
      logger.info('✅ Redis connected');
    });
  }
  return redisClient;
}

export async function connectRedis(): Promise<void> {
  const client = getRedis();
  if (redisClient?.status === 'ready') return;
  try {
    await client.connect();
  } catch (err) {
    logger.warn(
      { err },
      '⚠️  Redis unavailable — BullMQ queues and caching will not work until Redis is running',
    );
  }
}

export async function disconnectRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
    logger.info('✅ Redis disconnected');
  }
}

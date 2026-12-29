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

/**
 * Create a dedicated Redis connection for BullMQ Workers.
 * BullMQ requires maxRetriesPerRequest: null and dedicated connections for blocking ops.
 */
export function createBullMQConnection(): IORedis {
  const { REDIS_URL } = getEnv();
  const conn = new IORedis(REDIS_URL, {
    maxRetriesPerRequest: null,
  });
  conn.on('error', (err) => {
    logger.error({ err }, '❌ BullMQ Redis connection error');
  });
  return conn;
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

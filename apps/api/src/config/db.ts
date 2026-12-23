/**
 * MongoDB connection via Mongoose.
 * Replica set required for transactions (inventory reservation, order fulfilment).
 * Connection is established once at boot; graceful shutdown on process signals.
 */

import mongoose from 'mongoose';
import { getEnv } from './env';
import { logger } from './logger';

let isConnected = false;

export async function connectDB(): Promise<void> {
  if (isConnected) return;

  const { MONGODB_URI, NODE_ENV } = getEnv();

  try {
    await mongoose.connect(MONGODB_URI, {
      // Replica set is required for transactions; the URI should include ?replicaSet=rs0
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 30000,
      family: 4, // Prefer IPv4
    });

    isConnected = true;
    logger.info({ env: NODE_ENV }, '✅ MongoDB connected');

    // Handle connection events after initial connect
    mongoose.connection.on('disconnected', () => {
      isConnected = false;
      logger.warn('⚠️  MongoDB disconnected');
    });

    mongoose.connection.on('error', (err) => {
      logger.error({ err }, '❌ MongoDB connection error');
    });

    mongoose.connection.on('reconnected', () => {
      isConnected = true;
      logger.info('🔄 MongoDB reconnected');
    });
  } catch (err) {
    logger.error({ err }, '❌ Failed to connect to MongoDB');
    process.exit(1);
  }
}

export async function disconnectDB(): Promise<void> {
  if (!isConnected) return;
  await mongoose.disconnect();
  isConnected = false;
  logger.info('✅ MongoDB disconnected');
}

export { mongoose };

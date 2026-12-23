/**
 * Test database setup using local MongoDB instance.
 * For tests requiring transactions, use the replica set on port 27018.
 * For simple tests, use the standalone MongoDB on port 27017.
 */

import mongoose from 'mongoose';
import { loadEnv } from '../config/env';

export async function setupTestDB(): Promise<void> {
  // Load test environment variables
  process.env.NODE_ENV = 'test';
  process.env.PORT = '0';
  process.env.API_BASE_URL = 'http://localhost:0';
  process.env.WEB_BASE_URL = 'http://localhost:0';
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/eventflow_test';
  process.env.REDIS_URL = 'redis://127.0.0.1:6379';
  process.env.JWT_ACCESS_SECRET = 'test-access-secret-min-32-chars-long';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-min-32-chars-long';
  process.env.ARGON2_SECRET = 'test-argon2-secret';
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_test123';
  process.env.PAYSTACK_PUBLIC_KEY = 'pk_test_test123';
  process.env.PAYSTACK_WEBHOOK_SECRET = 'whsec_test123';
  process.env.PLATFORM_FEE_PERCENT = '5';
  process.env.PLATFORM_FEE_FLAT_KOBO = '100';
  process.env.EMAIL_PROVIDER = 'mock';
  process.env.SOCKET_IO_CORS_ORIGIN = 'http://localhost:5173';

  // Load env config (validates with Zod)
  loadEnv();

  // Connect mongoose to local MongoDB
  await mongoose.connect(process.env.MONGODB_URI!, {
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 30000,
    family: 4,
  });
}

export async function teardownTestDB(): Promise<void> {
  await mongoose.disconnect();
}

export { mongoose };

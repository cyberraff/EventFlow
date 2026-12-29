/**
 * Test database setup using mongodb-memory-server (replica set mode).
 * Spins up an in-memory MongoDB replica set for transaction support.
 * Zero external DB dependency.
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { loadEnv } from '../config/env';

let mongod: MongoMemoryReplSet | null = null;

export async function setupTestDB(): Promise<void> {
  // Load test environment variables
  process.env.NODE_ENV = 'test';
  process.env.PORT = '0';
  process.env.API_BASE_URL = 'http://localhost:0';
  process.env.WEB_BASE_URL = 'http://localhost:0';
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

  // Honour an explicit MONGOMS_SYSTEM_BINARY if provided; otherwise reuse any
  // cached mongod binary in ~/.cache/mongodb-binaries (avoids offline/Arch fallback mismatch).
  if (!process.env.MONGOMS_SYSTEM_BINARY) {
    const cacheDir = path.join(os.homedir(), '.cache', 'mongodb-binaries');
    if (fs.existsSync(cacheDir)) {
      const cached = fs
        .readdirSync(cacheDir)
        .find((name) => name.startsWith('mongod-') && !name.endsWith('.md5'));
      if (cached) {
        process.env.MONGOMS_SYSTEM_BINARY = path.join(cacheDir, cached);
      }
    }
  }

  // Start in-memory MongoDB replica set (required for transactions)
  mongod = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const uri = mongod.getUri();
  process.env.MONGODB_URI = uri;

  // Load env config (validates with Zod) — MONGODB_URI now points to memory server
  loadEnv();
}

export async function teardownTestDB(): Promise<void> {
  await mongoose.disconnect();
  if (mongod) {
    await mongod.stop();
    mongod = null;
  }
}

export { mongoose };

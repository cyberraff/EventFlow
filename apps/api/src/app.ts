/**
 * Express application setup.
 * Middleware order: CORS → Helmet → body parsing (raw body for webhooks) → logging → routes → error handler.
 */

import express, { Application } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { getEnv } from './config/env';
import { logger } from './config/logger';
import { authRoutes } from './modules/auth';
import { usersRoutes } from './modules/users';
import { eventsRoutes } from './modules/events';
import { ordersRoutes } from './modules/orders';
import { paymentsRoutes } from './modules/payments';
import { handlePaystackWebhook } from './modules/payments/controller';
import { ticketsRoutes } from './modules/tickets';
import { checkinRoutes } from './modules/checkin';
import { refundsRoutes } from './modules/refunds';
import { analyticsRoutes } from './modules/analytics';
import { adminRoutes } from './modules/admin';
import { handleGetOrganizerStats, handleGetAdminStats } from './modules/analytics/controller';
import { authenticate } from './middleware/auth';
import { authorizeRoles } from './middleware/rbac';
import { requestIdMiddleware } from './middleware/request-id';
import { nosqlInjectionGuard } from './middleware/nosql-guard';

export function createApp(): Application {
  const app = express();
  const { WEB_BASE_URL } = getEnv();

  // --- Request ID middleware (must be first) ---
  app.use(requestIdMiddleware);

  // --- Security middleware ---
  app.use(helmet());
  app.use(
    cors({
      origin: WEB_BASE_URL,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
    }),
  );

  // --- Body parsing ---
  // Raw body middleware must come BEFORE express.json() so webhook handlers
  // can access req.rawBody for Paystack signature verification (spec 8.2).
  app.use(
    express.json({
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  app.use(express.urlencoded({ extended: true }));

  // --- Cookie parsing (for httpOnly refresh token) ---
  app.use(cookieParser());

  // --- NoSQL injection guard ---
  app.use(nosqlInjectionGuard);

  // --- Request logging (includes requestId) ---
  app.use((req, _res, next) => {
    logger.debug({
      method: req.method,
      path: req.path,
      ip: req.ip,
      requestId: (req as any).requestId,
    });
    next();
  });

  // --- Health check (no auth) ---
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'eventflow-api' });
  });

  // --- Readiness check (MongoDB + Redis) ---
  app.get('/ready', async (_req, res) => {
    const mongoose = await import('mongoose').then((m) => m.default);
    const ioredis = await import('ioredis');

    let mongoOk = false;
    let redisOk = false;

    try {
      mongoOk = mongoose.connection.readyState === 1;
    } catch {
      mongoOk = false;
    }

    try {
      const redis = new ioredis.default(getEnv().REDIS_URL, {
        lazyConnect: true,
        connectTimeout: 2000,
      });
      await redis.connect();
      redisOk = redis.status === 'ready';
      await redis.quit();
    } catch {
      redisOk = false;
    }

    if (mongoOk && redisOk) {
      res.json({ status: 'ok', mongodb: true, redis: true });
    } else {
      res.status(503).json({
        status: 'fail',
        mongodb: mongoOk,
        redis: redisOk,
      });
    }
  });

  // --- API routes mounted under /api/v1 ---
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1', usersRoutes);
  app.use('/api/v1/events', eventsRoutes);
  app.use('/api/v1/orders', ordersRoutes);
  app.use('/api/v1/orders', paymentsRoutes);
  app.post('/api/v1/webhooks/paystack', handlePaystackWebhook);
  app.use('/api/v1/tickets', ticketsRoutes);
  app.use('/api/v1/events/:id/checkin', checkinRoutes);
  app.use('/api/v1/refund-requests', refundsRoutes);
  app.use('/api/v1/events', analyticsRoutes);
  app.get(
    '/api/v1/organizer/stats',
    authenticate,
    authorizeRoles('organizer', 'admin'),
    handleGetOrganizerStats,
  );
  app.get('/api/v1/admin/stats', authenticate, authorizeRoles('admin'), handleGetAdminStats);
  app.use('/api/v1/admin', adminRoutes);

  // --- Swagger UI (serve OpenAPI spec) ---
  app.get('/api/docs', (_req, res) => {
    res.sendFile('/home/eloke/Projects/EventFlow/docs/openapi.yaml', {
      headers: { 'Content-Type': 'application/yaml' },
    });
  });

  app.use('/api/v1', (_req, res) => {
    res.status(404).json({
      error: {
        code: 'not_found',
        message: 'API endpoint not found',
      },
    });
  });

  // --- 404 for unknown routes ---
  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'not_found',
        message: 'Route not found',
      },
    });
  });

  // --- Global error handler ---
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error({ err: err.message, stack: err.stack }, 'Unhandled error');

    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
      error: {
        code: err.code || 'internal_server_error',
        message: err.message || 'Internal server error',
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
      },
    });
  });

  return app;
}

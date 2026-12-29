/**
 * EventFlow API server entry point.
 * Bootstrap order: load env → connect DB → connect Redis → create app → listen.
 * Graceful shutdown on SIGTERM/SIGINT.
 * Socket.IO is attached to the HTTP server for real-time features.
 */

import 'dotenv/config';
import { loadEnv } from './config/env';
import { connectDB, disconnectDB } from './config/db';
import { connectRedis, disconnectRedis } from './config/redis';
import { createApp } from './app';
import { logger } from './config/logger';
import { Server as IOServer, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';

let server: ReturnType<typeof createApp> extends never ? never : any;
let io: IOServer | null = null;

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

    // 5. Attach Socket.IO server to HTTP server
    const httpServer = app.listen(env.PORT);
    server = httpServer as any;

    io = new IOServer(httpServer, {
      cors: {
        origin: env.SOCKET_IO_CORS_ORIGIN || env.WEB_BASE_URL,
        credentials: true,
      },
      pingTimeout: 60000,
      pingInterval: 25000,
    });

    // JWT auth middleware for Socket.IO connections
    io.use((socket: Socket, next) => {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        return next(new Error('Authentication required'));
      }

      try {
        const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as {
          userId: string;
          email: string;
          roles: string[];
        };
        (socket as any).user = {
          userId: decoded.userId,
          email: decoded.email,
          roles: decoded.roles,
        };
        next();
      } catch {
        next(new Error('Invalid or expired token'));
      }
    });

    io.on('connection', (socket: Socket) => {
      const user = (socket as any).user;
      logger.info({ userId: user.userId, socketId: socket.id }, 'Socket.IO client connected');

      // Join organizer room for the organizer's own events
      if (user.roles.includes('organizer') || user.roles.includes('admin')) {
        socket.join(`event:${user.userId}:organizer`);
        logger.info(
          { userId: user.userId, room: `event:${user.userId}:organizer` },
          'Joined organizer room',
        );
      }

      socket.on('disconnect', () => {
        logger.info({ userId: user.userId, socketId: socket.id }, 'Socket.IO client disconnected');
      });
    });

    logger.info('✅ Socket.IO server attached');

    // 6. Start listening
    logger.info(
      { port: env.PORT, env: env.NODE_ENV },
      `✅ EventFlow API listening on port ${env.PORT}`,
    );
  } catch (err) {
    logger.error({ err }, '❌ Failed to bootstrap API');
    process.exit(1);
  }
}

// Graceful shutdown
async function shutdown(signal: string) {
  logger.info({ signal }, '🛑 Shutting down...');
  try {
    if (io) {
      await io.close();
      logger.info('✅ Socket.IO server closed');
    }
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

export { io };

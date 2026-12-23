/**
 * Structured JSON logger with Pino.
 * Logs include request IDs from day one per the observability requirement.
 */

import pino from 'pino';

const isProduction = process.env.NODE_ENV === 'production';

export const logger = pino({
  level: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
  transport: isProduction
    ? undefined
    : {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      },
  timestamp: isProduction,
  formatters: {
    level(label) {
      return { level: label };
    },
  },
  redact: [
    'req.headers.authorization',
    'req.headers.cookie',
    "res.headers['set-cookie']",
    'passwordHash',
    'rawVerifyResponse',
  ],
});

/**
 * Child logger with a request ID for correlating logs across a request.
 */
export function createRequestLogger(requestId: string) {
  return logger.child({ requestId });
}

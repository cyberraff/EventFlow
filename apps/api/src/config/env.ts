/**
 * Environment configuration validated with Zod at startup.
 * All config comes from environment variables only (twelve-factor).
 */

import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z
      .string()
      .default('4000')
      .transform((val) => parseInt(val, 10)),
    API_BASE_URL: z.string().url(),
    WEB_BASE_URL: z.string().url(),

    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    REDIS_URL: z.string().min(1, 'REDIS_URL is required'),

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    ACCESS_TOKEN_TTL_SECONDS: z
      .string()
      .default('900')
      .transform((val) => parseInt(val, 10)),
    REFRESH_TOKEN_TTL_SECONDS: z
      .string()
      .default('604800')
      .transform((val) => parseInt(val, 10)),

    // Dedicated HMAC secret for signing QR ticket payloads.
    // Optional in development (falls back to JWT_ACCESS_SECRET); required in production.
    QR_SIGNING_SECRET: z.string().min(32).optional(),

    ARGON2_SECRET: z.string().min(1, 'ARGON2_SECRET is required'),

    PAYSTACK_SECRET_KEY: z.string().min(1, 'PAYSTACK_SECRET_KEY is required'),
    PAYSTACK_PUBLIC_KEY: z.string().min(1, 'PAYSTACK_PUBLIC_KEY is required'),
    PAYSTACK_WEBHOOK_SECRET: z.string().min(1, 'PAYSTACK_WEBHOOK_SECRET is required'),

    PLATFORM_FEE_PERCENT: z
      .string()
      .default('5')
      .transform((val) => parseInt(val, 10)),
    PLATFORM_FEE_FLAT_KOBO: z
      .string()
      .default('100')
      .transform((val) => parseInt(val, 10)),

    EMAIL_PROVIDER: z.enum(['resend', 'brevo', 'mock']).default('mock'),
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().email().default('noreply@eventflow.local'),

    CLOUDINARY_CLOUD_NAME: z.string().optional(),
    CLOUDINARY_API_KEY: z.string().optional(),
    CLOUDINARY_API_SECRET: z.string().optional(),

    SOCKET_IO_CORS_ORIGIN: z.string().default('http://localhost:5173'),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production' && !data.QR_SIGNING_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['QR_SIGNING_SECRET'],
        message: 'QR_SIGNING_SECRET is required in production',
      });
    }
    if (data.EMAIL_PROVIDER === 'resend' && !data.RESEND_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['RESEND_API_KEY'],
        message: 'RESEND_API_KEY is required when EMAIL_PROVIDER is resend',
      });
    }
    if (data.NODE_ENV === 'production' && data.EMAIL_PROVIDER === 'brevo') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['EMAIL_PROVIDER'],
        message: 'Brevo email provider is not implemented; use resend or mock',
      });
    }
  });

type Env = z.infer<typeof envSchema>;

let env: Env;

export function loadEnv(): Env {
  if (env) return env;
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error('❌ Invalid environment variables:');
    console.error(result.error.format());
    process.exit(1);
  }
  env = result.data;
  return env;
}

export function getEnv(): Env {
  if (!env) {
    throw new Error('Environment not loaded. Call loadEnv() first.');
  }
  return env;
}

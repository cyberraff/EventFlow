/**
 * Auth routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 * Rate limiting applied to auth endpoints to prevent abuse.
 */

import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  handleRegister,
  handleVerifyEmail,
  handleLogin,
  handleRefresh,
  handleLogout,
  handleForgotPassword,
  handleResetPassword,
  authErrorHandler,
} from './controller';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '@eventflow/shared';

const router = Router();

// --- Rate limiting for auth endpoints ---
const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // max 20 requests per window per IP
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    error: {
      code: 'too_many_requests',
      message: 'Too many requests, please try again later',
    },
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// --- Public routes ---

router.post('/register', authRateLimit, validate(registerSchema, 'body'), handleRegister);

router.post('/verify-email', validate(verifyEmailSchema, 'body'), handleVerifyEmail);

router.post('/login', authRateLimit, validate(loginSchema, 'body'), handleLogin);

router.post('/refresh', authRateLimit, handleRefresh);

router.post(
  '/forgot-password',
  authRateLimit,
  validate(forgotPasswordSchema, 'body'),
  handleForgotPassword,
);

router.post(
  '/reset-password',
  authRateLimit,
  validate(resetPasswordSchema, 'body'),
  handleResetPassword,
);

// --- Authenticated routes ---

router.post('/logout', authenticate, handleLogout);

// --- Auth-specific error handler (must be after routes) ---
router.use(authErrorHandler);

export default router;

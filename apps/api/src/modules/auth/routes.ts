/**
 * Auth routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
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

// --- Public routes ---

router.post('/register', validate(registerSchema, 'body'), handleRegister);

router.post('/verify-email', validate(verifyEmailSchema, 'body'), handleVerifyEmail);

router.post('/login', validate(loginSchema, 'body'), handleLogin);

router.post('/refresh', handleRefresh);

router.post('/forgot-password', validate(forgotPasswordSchema, 'body'), handleForgotPassword);

router.post('/reset-password', validate(resetPasswordSchema, 'body'), handleResetPassword);

// --- Authenticated routes ---

router.post('/logout', authenticate, handleLogout);

// --- Auth-specific error handler (must be after routes) ---
router.use(authErrorHandler);

export default router;

/**
 * Auth controller — HTTP layer only.
 * Parses request, calls service, sends response. No business logic here.
 */

import { Request, Response, NextFunction } from 'express';
import {
  register,
  verifyEmail,
  login,
  refreshTokens,
  logout,
  resolveRefreshTokenFamilyId,
  forgotPassword,
  resetPassword,
  AuthError,
} from './service';
import { sendVerificationEmail, sendPasswordResetEmail } from '../notifications/service';
import type { AuthenticatedRequest } from '../../middleware/auth';

// ---------------------------------------------------------------------------
// Cookie options
// ---------------------------------------------------------------------------

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
};

// ---------------------------------------------------------------------------
// POST /auth/register
// ---------------------------------------------------------------------------

export async function handleRegister(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { user, verificationToken } = await register(req.body);

    // Enqueue verification email (notifications module)
    await sendVerificationEmail(user.email, verificationToken);

    res.status(201).json({
      data: {
        userId: user._id,
        email: user.email,
        emailVerified: user.emailVerified,
        // In dev/test, return the token so it can be tested without an email provider
        ...(process.env.NODE_ENV !== 'production' && {
          verificationToken,
        }),
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /auth/verify-email
// ---------------------------------------------------------------------------

export async function handleVerifyEmail(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await verifyEmail(req.body.token);
    res.json({ data: { message: 'Email verified successfully' } });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /auth/login
// ---------------------------------------------------------------------------

export async function handleLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { user, tokenPair } = await login({
      email: req.body.email,
      password: req.body.password,
      userAgent: req.get('User-Agent'),
      ip: req.ip,
    });

    // Set refresh token in httpOnly cookie
    res.cookie('refreshToken', tokenPair.refreshToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    res.json({
      data: {
        accessToken: tokenPair.accessToken,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          roles: user.roles,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /auth/refresh
// ---------------------------------------------------------------------------

export async function handleRefresh(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const refreshToken = req.cookies?.refreshToken;

    if (!refreshToken) {
      res.status(401).json({
        error: { code: 'unauthorized', message: 'No refresh token cookie' },
      });
      return;
    }

    const { user, tokenPair } = await refreshTokens({
      refreshToken,
      userAgent: req.get('User-Agent'),
      ip: req.ip,
    });

    // Rotate the cookie with the new refresh token
    res.cookie('refreshToken', tokenPair.refreshToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      data: {
        accessToken: tokenPair.accessToken,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          roles: user.roles,
        },
      },
    });
  } catch (err) {
    // Clear cookie on refresh failure
    res.clearCookie('refreshToken', { path: '/' });
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /auth/logout
// ---------------------------------------------------------------------------

export async function handleLogout(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const refreshToken = req.cookies?.refreshToken;

    if (req.authUser && refreshToken) {
      const familyId = await resolveRefreshTokenFamilyId(refreshToken);
      if (familyId) {
        await logout(req.authUser.userId, familyId);
      }
    }

    res.clearCookie('refreshToken', { path: '/' });
    res.json({ data: { message: 'Logged out' } });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /auth/forgot-password
// ---------------------------------------------------------------------------

export async function handleForgotPassword(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { resetToken } = await forgotPassword(req.body.email);

    // Enqueue reset email only if the email exists (token is non-empty)
    if (resetToken) {
      await sendPasswordResetEmail(req.body.email, resetToken);
    }

    // Always return 200 to prevent email enumeration
    res.json({
      data: {
        message: 'If the email exists, a reset link has been sent',
        ...(process.env.NODE_ENV !== 'production' && { resetToken }),
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /auth/reset-password
// ---------------------------------------------------------------------------

export async function handleResetPassword(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await resetPassword({
      token: req.body.token,
      password: req.body.password,
    });
    res.json({ data: { message: 'Password reset successfully' } });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Error handler for AuthError
// ---------------------------------------------------------------------------

export function authErrorHandler(
  err: Error,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (err instanceof AuthError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }
  next(err);
}

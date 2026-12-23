/**
 * Auth service — business logic layer.
 * All auth business logic lives here. No HTTP (req/res) — pure functions + DB calls.
 * Follows the layering rule: services never touch req or res.
 */

import {
  UserModel,
  RefreshTokenModel,
  type UserDocument,
  type RefreshTokenDocument,
} from './model';
import {
  hashPassword,
  verifyPassword,
  generateRandomToken,
  signAccessToken,
  signRefreshToken,
  hashToken,
  verifyTokenHash,
  buildAuthUser,
  generateFamilyId,
  type TokenPair,
} from './crypto';
import { logger } from '../../config/logger';
import { Types } from 'mongoose';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class AuthError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

// ---------------------------------------------------------------------------
// Register
// ---------------------------------------------------------------------------

export async function register(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: UserDocument; verificationToken: string }> {
  const { email, password, name } = input;

  // Check if email already exists
  const existingUser = await UserModel.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    throw new AuthError('email_already_exists', 'Email already registered', 409);
  }

  // Hash password
  const passwordHash = await hashPassword(password);

  // Generate email verification token
  const verificationToken = generateRandomToken();
  const verificationExpires = new Date(Date.now() + 30 * 60 * 1000); // 30 min

  // Create user
  const user = await UserModel.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    roles: ['attendee'],
    emailVerified: false,
    emailVerificationToken: verificationToken,
    emailVerificationExpires: verificationExpires,
    status: 'active',
  });

  logger.info({ userId: user._id, email }, 'User registered');

  return { user, verificationToken };
}

// ---------------------------------------------------------------------------
// Verify email
// ---------------------------------------------------------------------------

export async function verifyEmail(token: string): Promise<UserDocument> {
  const user = await UserModel.findOne({
    emailVerificationToken: token,
    emailVerificationExpires: { $gt: new Date() },
  });

  if (!user) {
    throw new AuthError(
      'invalid_or_expired_token',
      'Invalid or expired email verification token',
      400,
    );
  }

  user.emailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();

  logger.info({ userId: user._id, email: user.email }, 'Email verified');

  return user;
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

export async function login(input: {
  email: string;
  password: string;
  userAgent?: string;
  ip?: string;
}): Promise<{ user: UserDocument; tokenPair: TokenPair }> {
  const { email, password, userAgent, ip } = input;

  const user = await UserModel.findOne({ email: email.toLowerCase() });
  if (!user) {
    throw new AuthError('invalid_credentials', 'Invalid email or password', 401);
  }

  if (user.status === 'suspended') {
    throw new AuthError('account_suspended', 'Account is suspended', 403);
  }

  if (!(await verifyPassword(user.passwordHash, password))) {
    throw new AuthError('invalid_credentials', 'Invalid email or password', 401);
  }

  if (!user.emailVerified) {
    throw new AuthError('email_not_verified', 'Please verify your email before logging in', 403);
  }

  // Create token family and issue tokens
  const familyId = generateFamilyId();
  const accessToken = signAccessToken(
    buildAuthUser({ _id: user._id.toString(), email: user.email, roles: user.roles }),
  );
  const refreshTokenPlain = signRefreshToken({ userId: user._id.toString(), familyId });
  const refreshTokenHash = await hashToken(refreshTokenPlain);

  const refreshTokenExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  await RefreshTokenModel.create({
    userId: user._id,
    tokenHash: refreshTokenHash,
    familyId,
    expiresAt: refreshTokenExpires,
    userAgent,
    ip,
  });

  logger.info({ userId: user._id, email, familyId }, 'User logged in');

  return { user, tokenPair: { accessToken, refreshToken: refreshTokenPlain } };
}

// ---------------------------------------------------------------------------
// Refresh token rotation with reuse detection
// ---------------------------------------------------------------------------

export async function refreshTokens(input: {
  refreshToken: string;
  userAgent?: string;
  ip?: string;
}): Promise<{ user: UserDocument; tokenPair: TokenPair }> {
  const { refreshToken, userAgent, ip } = input;

  // Find the refresh token record by comparing hashes
  // We need to find all non-revoked tokens and check each hash
  const tokens = await RefreshTokenModel.find({
    revokedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  }).populate('userId');

  let matchedToken: RefreshTokenDocument | null = null;
  let matchedUser: UserDocument | null = null;

  for (const token of tokens) {
    const isMatch = await verifyTokenHash(token.tokenHash, refreshToken);
    if (isMatch) {
      matchedToken = token;
      matchedUser = token.userId as unknown as UserDocument;
      break;
    }
  }

  if (!matchedToken || !matchedUser) {
    throw new AuthError('invalid_refresh_token', 'Invalid or expired refresh token', 401);
  }

  const user = matchedUser as UserDocument;

  // Reuse detection: if this token family has already been reused (revoked),
  // revoke the entire family
  if (matchedToken.revokedAt) {
    // Revoke all tokens in this family (potential token theft)
    await RefreshTokenModel.updateMany(
      { familyId: matchedToken.familyId },
      { $set: { revokedAt: new Date() } },
    );
    logger.warn(
      { userId: user._id, familyId: matchedToken.familyId },
      'Refresh token reuse detected — revoking entire token family',
    );
    throw new AuthError('token_family_revoked', 'Token family revoked due to reuse detection', 401);
  }

  // Rotate: revoke the old token
  matchedToken.revokedAt = new Date();
  matchedToken.replacedBy = generateRandomToken();
  await matchedToken.save();

  // Issue new tokens with the same familyId
  const newFamilyId = matchedToken.familyId; // Keep same family for rotation chain
  const accessToken = signAccessToken(
    buildAuthUser({ _id: user._id.toString(), email: user.email, roles: user.roles }),
  );
  const refreshTokenPlain = signRefreshToken({
    userId: user._id.toString(),
    familyId: newFamilyId,
  });
  const refreshTokenHash = await hashToken(refreshTokenPlain);
  const refreshTokenExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await RefreshTokenModel.create({
    userId: user._id,
    tokenHash: refreshTokenHash,
    familyId: newFamilyId,
    expiresAt: refreshTokenExpires,
    userAgent,
    ip,
  });

  logger.info({ userId: user._id, email: user.email, familyId: newFamilyId }, 'Tokens rotated');

  return { user, tokenPair: { accessToken, refreshToken: refreshTokenPlain } };
}

// ---------------------------------------------------------------------------
// Logout — revoke token family
// ---------------------------------------------------------------------------

export async function logout(userId: string, familyId?: string): Promise<void> {
  const query: any = { userId: new Types.ObjectId(userId) };
  if (familyId) {
    query.familyId = familyId;
  }

  await RefreshTokenModel.updateMany(query, { $set: { revokedAt: new Date() } });

  logger.info({ userId, familyId }, 'User logged out');
}

// ---------------------------------------------------------------------------
// Forgot password — generate reset token
// ---------------------------------------------------------------------------

export async function forgotPassword(email: string): Promise<{ resetToken: string }> {
  const user = await UserModel.findOne({ email: email.toLowerCase() });
  if (!user) {
    // Don't reveal whether email exists
    logger.debug({ email }, 'Forgot password for non-existent email');
    return { resetToken: '' };
  }

  const resetToken = generateRandomToken();
  const resetExpires = new Date(Date.now() + 30 * 60 * 1000); // 30 min

  user.passwordResetToken = resetToken;
  user.passwordResetExpires = resetExpires;
  await user.save();

  logger.info({ userId: user._id, email }, 'Password reset token generated');

  return { resetToken };
}

// ---------------------------------------------------------------------------
// Reset password — validate reset token and set new password
// ---------------------------------------------------------------------------

export async function resetPassword(input: {
  token: string;
  password: string;
}): Promise<UserDocument> {
  const { token, password } = input;

  const user = await UserModel.findOne({
    passwordResetToken: token,
    passwordResetExpires: { $gt: new Date() },
  });

  if (!user) {
    throw new AuthError('invalid_or_expired_token', 'Invalid or expired password reset token', 400);
  }

  const passwordHash = await hashPassword(password);

  user.passwordHash = passwordHash;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  await user.save();

  // Revoke all existing refresh tokens (force re-login)
  await RefreshTokenModel.updateMany({ userId: user._id }, { $set: { revokedAt: new Date() } });

  logger.info({ userId: user._id, email: user.email }, 'Password reset');

  return user;
}

// ---------------------------------------------------------------------------
// Get user by ID
// ---------------------------------------------------------------------------

export async function getUserById(userId: string): Promise<UserDocument | null> {
  return UserModel.findById(userId);
}

// ---------------------------------------------------------------------------
// Get user by email
// ---------------------------------------------------------------------------

export async function getUserByEmail(email: string): Promise<UserDocument | null> {
  return UserModel.findOne({ email: email.toLowerCase() });
}

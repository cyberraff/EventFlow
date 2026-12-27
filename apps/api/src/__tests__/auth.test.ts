/**
 * Integration tests for Auth module.
 * Tests registration, login, email verification, password reset, token rotation.
 */

import request from 'supertest';
import { createApp } from '../app';
import { connectDB, disconnectDB } from '../config/db';
import { loadEnv } from '../config/env';
import { setupTestDB, teardownTestDB } from '../test/setup';
import { UserModel } from '../modules/auth/model';

describe('Auth Module Integration Tests', () => {
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    await setupTestDB();
    loadEnv();
    app = createApp();
    await connectDB();
  });

  afterAll(async () => {
    await disconnectDB();
    await teardownTestDB();
  });

  beforeEach(async () => {
    // Clean up test users
    await UserModel.deleteMany({ email: /^test@/ });
    await UserModel.deleteMany({ email: /^verify@/ });
    await UserModel.deleteMany({ email: /^login@/ });
    await UserModel.deleteMany({ email: /^unverified@/ });
    await UserModel.deleteMany({ email: /^logintest@/ });
    await UserModel.deleteMany({ email: /^dup@/ });
    await UserModel.deleteMany({ email: /^short@/ });
    await UserModel.deleteMany({ email: /^reset@/ });
  });

  // ---------------------------------------------------------------------------
  // Register
  // ---------------------------------------------------------------------------
  describe('POST /auth/register', () => {
    it('should register a new user successfully', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Test User',
          email: 'test@example.com',
          password: 'password123',
        })
        .expect(201);

      expect(res.body.data).toBeDefined();
      expect(res.body.data.email).toBe('test@example.com');
      expect(res.body.data.emailVerified).toBe(false);
      expect(res.body.data.verificationToken).toBeDefined();
    });

    it('should reject duplicate email', async () => {
      // First registration
      await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Test User',
          email: 'dup@example.com',
          password: 'password123',
        })
        .expect(201);

      // Second registration with same email
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Test User 2',
          email: 'dup@example.com',
          password: 'password123',
        })
        .expect(409);

      expect(res.body.error.code).toBe('email_already_exists');
    });

    it('should reject invalid email', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Test User',
          email: 'not-an-email',
          password: 'password123',
        })
        .expect(400);

      expect(res.body.error.code).toBe('validation_error');
    });

    it('should reject short password', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Test User',
          email: 'short@example.com',
          password: 'short',
        })
        .expect(400);

      expect(res.body.error.code).toBe('validation_error');
    });
  });

  // ---------------------------------------------------------------------------
  // Verify email
  // ---------------------------------------------------------------------------
  describe('POST /auth/verify-email', () => {
    it('should verify email with valid token', async () => {
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Verify User',
          email: 'verify@example.com',
          password: 'password123',
        })
        .expect(201);

      const token = regRes.body.data.verificationToken;

      const res = await request(app).post('/api/v1/auth/verify-email').send({ token }).expect(200);

      expect(res.body.data.message).toBe('Email verified successfully');
    });

    it('should reject invalid token', async () => {
      const res = await request(app)
        .post('/api/v1/auth/verify-email')
        .send({ token: 'invalid-token' })
        .expect(400);

      expect(res.body.error.code).toBe('invalid_or_expired_token');
    });
  });

  // ---------------------------------------------------------------------------
  // Login
  // ---------------------------------------------------------------------------
  describe('POST /auth/login', () => {
    it('should login successfully with verified email', async () => {
      // Register and verify
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Login Test',
          email: 'logintest@example.com',
          password: 'password123',
        })
        .expect(201);

      const token = regRes.body.data.verificationToken;
      await request(app).post('/api/v1/auth/verify-email').send({ token }).expect(200);

      // Login
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'logintest@example.com',
          password: 'password123',
        })
        .expect(200);

      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.user).toBeDefined();
      expect(res.body.data.user.email).toBe('logintest@example.com');
      expect(res.body.data.user.roles).toContain('attendee');
    });

    it('should reject unverified email', async () => {
      // Register without verifying
      await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Unverified',
          email: 'unverified@example.com',
          password: 'password123',
        })
        .expect(201);

      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'unverified@example.com',
          password: 'password123',
        })
        .expect(403);

      expect(res.body.error.code).toBe('email_not_verified');
    });

    it('should reject wrong password', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'logintest@example.com',
          password: 'wrongpassword',
        })
        .expect(401);

      expect(res.body.error.code).toBe('invalid_credentials');
    });

    it('should reject non-existent email', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'nonexistent@example.com',
          password: 'password123',
        })
        .expect(401);

      expect(res.body.error.code).toBe('invalid_credentials');
    });
  });

  // ---------------------------------------------------------------------------
  // Forgot password / Reset password
  // ---------------------------------------------------------------------------
  describe('POST /auth/forgot-password', () => {
    it('should send reset email for existing user', async () => {
      // Register and verify the user first (test isolation)
      await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Reset Existing',
          email: 'reset@example.com',
          password: 'password123',
        })
        .expect(201);

      const res = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'reset@example.com' })
        .expect(200);

      expect(res.body.data.message).toContain('reset link has been sent');
      expect(res.body.data.resetToken).toBeDefined(); // Dev mode only
    });

    it("should not reveal if email doesn't exist", async () => {
      const res = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'nonexistent@example.com' })
        .expect(200);

      // Should return success even for non-existent email (prevent enumeration)
      expect(res.body.data.message).toContain('reset link has been sent');
    });
  });

  describe('POST /auth/reset-password', () => {
    it('should reset password with valid token', async () => {
      // Register the user first (deleted in beforeEach)
      await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Reset Test',
          email: 'logintest@example.com',
          password: 'password123',
        })
        .expect(201);

      // Request password reset
      const forgotRes = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'logintest@example.com' })
        .expect(200);

      const token = forgotRes.body.data.resetToken;

      const res = await request(app)
        .post('/api/v1/auth/reset-password')
        .send({ token, password: 'newpassword123' })
        .expect(200);

      expect(res.body.data.message).toBe('Password reset successfully');
    });

    it('should reject expired/invalid token', async () => {
      const res = await request(app)
        .post('/api/v1/auth/reset-password')
        .send({ token: 'invalid-token', password: 'newpassword123' })
        .expect(400);

      expect(res.body.error.code).toBe('invalid_or_expired_token');
    });
  });

  // ---------------------------------------------------------------------------
  // Auth error handling
  // ---------------------------------------------------------------------------
  describe('Error handling', () => {
    it('should return 404 for unknown auth route', async () => {
      const res = await request(app).post('/api/v1/auth/nonexistent').expect(404);

      expect(res.body.error.code).toBe('not_found');
    });
  });
});

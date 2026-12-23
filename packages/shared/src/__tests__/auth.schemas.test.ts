/**
 * Unit tests for Auth Zod schemas.
 * Tests validation rules for registration, login, password reset, etc.
 */

import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  updateProfileSchema,
  type RegisterInput,
  type LoginInput,
  type VerifyEmailInput,
  type ForgotPasswordInput,
  type ResetPasswordInput,
  type UpdateProfileInput,
} from '../schemas/auth';

describe('Auth Zod Schemas', () => {
  // ---------------------------------------------------------------------------
  // Register schema
  // ---------------------------------------------------------------------------
  describe('registerSchema', () => {
    it('should accept valid registration data', () => {
      const input: RegisterInput = {
        name: 'John Doe',
        email: 'john@example.com',
        password: 'password123',
      };
      const result = registerSchema.safeParse(input);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.email).toBe('john@example.com');
        expect(result.data.password).toBe('password123');
      }
    });

    it('should reject missing name', () => {
      const result = registerSchema.safeParse({
        email: 'john@example.com',
        password: 'password123',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].path).toContain('name');
      }
    });

    it('should reject missing email', () => {
      const result = registerSchema.safeParse({
        name: 'John Doe',
        password: 'password123',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].path).toContain('email');
      }
    });

    it('should reject invalid email format', () => {
      const result = registerSchema.safeParse({
        name: 'John Doe',
        email: 'not-an-email',
        password: 'password123',
      });
      expect(result.success).toBe(false);
    });

    it('should reject password shorter than 8 characters', () => {
      const result = registerSchema.safeParse({
        name: 'John Doe',
        email: 'john@example.com',
        password: 'short',
      });
      expect(result.success).toBe(false);
    });

    it('should lowercase email', () => {
      const result = registerSchema.safeParse({
        name: 'John Doe',
        email: 'JOHN@EXAMPLE.COM',
        password: 'password123',
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.email).toBe('john@example.com');
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Login schema
  // ---------------------------------------------------------------------------
  describe('loginSchema', () => {
    it('should accept valid login data', () => {
      const input: LoginInput = {
        email: 'john@example.com',
        password: 'password123',
      };
      const result = loginSchema.safeParse(input);
      expect(result.success).toBe(true);
    });

    it('should reject missing password', () => {
      const result = loginSchema.safeParse({
        email: 'john@example.com',
      });
      expect(result.success).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // Verify email schema
  // ---------------------------------------------------------------------------
  describe('verifyEmailSchema', () => {
    it('should accept valid token', () => {
      const input: VerifyEmailInput = {
        token: 'abc123def456',
      };
      const result = verifyEmailSchema.safeParse(input);
      expect(result.success).toBe(true);
    });

    it('should reject missing token', () => {
      const result = verifyEmailSchema.safeParse({});
      expect(result.success).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // Forgot password schema
  // ---------------------------------------------------------------------------
  describe('forgotPasswordSchema', () => {
    it('should accept valid email', () => {
      const input: ForgotPasswordInput = {
        email: 'john@example.com',
      };
      const result = forgotPasswordSchema.safeParse(input);
      expect(result.success).toBe(true);
    });

    it('should reject invalid email', () => {
      const result = forgotPasswordSchema.safeParse({
        email: 'not-an-email',
      });
      expect(result.success).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // Reset password schema
  // ---------------------------------------------------------------------------
  describe('resetPasswordSchema', () => {
    it('should accept valid reset data', () => {
      const input: ResetPasswordInput = {
        token: 'abc123def456',
        password: 'newpassword123',
      };
      const result = resetPasswordSchema.safeParse(input);
      expect(result.success).toBe(true);
    });

    it('should reject short password', () => {
      const result = resetPasswordSchema.safeParse({
        token: 'abc123def456',
        password: 'short',
      });
      expect(result.success).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // Update profile schema
  // ---------------------------------------------------------------------------
  describe('updateProfileSchema', () => {
    it('should accept valid profile update', () => {
      const input: UpdateProfileInput = {
        name: 'Jane Doe',
        email: 'jane@example.com',
      };
      const result = updateProfileSchema.safeParse(input);
      expect(result.success).toBe(true);
    });

    it('should accept partial update (name only)', () => {
      const result = updateProfileSchema.safeParse({
        name: 'Jane Doe',
      });
      expect(result.success).toBe(true);
    });

    it('should accept partial update (email only)', () => {
      const result = updateProfileSchema.safeParse({
        email: 'jane@example.com',
      });
      expect(result.success).toBe(true);
    });

    it('should reject empty update', () => {
      const result = updateProfileSchema.safeParse({});
      expect(result.success).toBe(false);
    });
  });
});

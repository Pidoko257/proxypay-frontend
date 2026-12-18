/**
 * Tests for useAuthContext hook
 * Validates authentication and authorization logic
 */

import {
  useAuthUser,
  useAuthorizeUser,
  validateUserId,
  useHasRole,
  useClearAuth,
} from '../useAuthContext'

describe('useAuthContext', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  describe('useAuthUser', () => {
    it('should return null when not authenticated', () => {
      const user = useAuthUser()
      expect(user).toBeNull()
    })

    it('should extract user from auth_user_id and auth_user localStorage', () => {
      localStorage.setItem('auth_user_id', 'user-123')
      localStorage.setItem(
        'auth_user',
        JSON.stringify({
          email: 'test@example.com',
          role: 'admin',
        })
      )

      const user = useAuthUser()
      expect(user).not.toBeNull()
      expect(user?.id).toBe('user-123')
      expect(user?.email).toBe('test@example.com')
      expect(user?.role).toBe('admin')
    })

    it('should extract user from JWT token when auth_user is not available', () => {
      const payload = {
        sub: 'user-456',
        email: 'jwt@example.com',
        role: 'analyst',
      }
      const token = `header.${btoa(JSON.stringify(payload))}.signature`
      localStorage.setItem('auth_token', token)

      const user = useAuthUser()
      expect(user).not.toBeNull()
      expect(user?.id).toBe('user-456')
      expect(user?.email).toBe('jwt@example.com')
      expect(user?.role).toBe('analyst')
    })

    it('should prefer auth_user_id over JWT token', () => {
      const jwtPayload = {
        sub: 'jwt-user',
        email: 'jwt@example.com',
        role: 'viewer',
      }
      const token = `header.${btoa(JSON.stringify(jwtPayload))}.signature`
      localStorage.setItem('auth_token', token)

      localStorage.setItem('auth_user_id', 'explicit-user')
      localStorage.setItem(
        'auth_user',
        JSON.stringify({
          email: 'explicit@example.com',
          role: 'admin',
        })
      )

      const user = useAuthUser()
      expect(user?.id).toBe('explicit-user')
      expect(user?.email).toBe('explicit@example.com')
      expect(user?.role).toBe('admin')
    })

    it('should handle invalid JSON in auth_user', () => {
      localStorage.setItem('auth_user_id', 'user-123')
      localStorage.setItem('auth_user', 'invalid json')

      const user = useAuthUser()
      expect(user).toBeNull()
    })

    it('should return viewer role for invalid role values', () => {
      localStorage.setItem('auth_user_id', 'user-123')
      localStorage.setItem(
        'auth_user',
        JSON.stringify({
          email: 'test@example.com',
          role: 'invalid_role',
        })
      )

      const user = useAuthUser()
      expect(user?.role).toBe('viewer')
    })

    it('should handle malformed JWT token', () => {
      localStorage.setItem('auth_token', 'invalid.token')
      const user = useAuthUser()
      expect(user).toBeNull()
    })
  })

  describe('useAuthorizeUser', () => {
    it('should authorize matching user IDs', () => {
      localStorage.setItem('auth_user_id', 'user-123')
      localStorage.setItem(
        'auth_user',
        JSON.stringify({
          email: 'test@example.com',
          role: 'viewer',
        })
      )

      const authorized = useAuthorizeUser('user-123')
      expect(authorized).toBe(true)
    })

    it('should reject mismatched user IDs for non-admins', () => {
      localStorage.setItem('auth_user_id', 'user-123')
      localStorage.setItem(
        'auth_user',
        JSON.stringify({
          email: 'test@example.com',
          role: 'viewer',
        })
      )

      const authorized = useAuthorizeUser('user-456')
      expect(authorized).toBe(false)
    })

    it('should allow admins to access any user ID', () => {
      localStorage.setItem('auth_user_id', 'admin-user')
      localStorage.setItem(
        'auth_user',
        JSON.stringify({
          email: 'admin@example.com',
          role: 'admin',
        })
      )

      expect(useAuthorizeUser('user-123')).toBe(true)
      expect(useAuthorizeUser('user-456')).toBe(true)
      expect(useAuthorizeUser('other-admin')).toBe(true)
    })

    it('should return false when not authenticated', () => {
      const authorized = useAuthorizeUser('user-123')
      expect(authorized).toBe(false)
    })

    it('should allow analysts to access only their own data', () => {
      localStorage.setItem('auth_user_id', 'analyst-user')
      localStorage.setItem(
        'auth_user',
        JSON.stringify({
          email: 'analyst@example.com',
          role: 'analyst',
        })
      )

      expect(useAuthorizeUser('analyst-user')).toBe(true)
      expect(useAuthorizeUser('other-user')).toBe(false)
    })
  })

  describe('validateUserId', () => {
    it('should accept valid user IDs', () => {
      expect(validateUserId('user-123')).toBe(true)
      expect(validateUserId('user_456')).toBe(true)
      expect(validateUserId('User.Name')).toBe(true)
      expect(validateUserId('user@example.com')).toBe(true)
      expect(validateUserId('550e8400e29b41d4a716446655440000')).toBe(true)
    })

    it('should reject invalid user IDs', () => {
      expect(validateUserId('user@#$')).toBe(false) // Invalid characters
      expect(validateUserId('user<script>')).toBe(false) // XSS attempt
      expect(validateUserId('user"sql')).toBe(false) // SQL injection attempt
      expect(validateUserId('user; DROP')).toBe(false) // SQL injection
      expect(validateUserId('')).toBe(false) // Empty string
      expect(validateUserId('a'.repeat(256))).toBe(false) // Too long
    })

    it('should reject non-string values', () => {
      expect(validateUserId(123)).toBe(false)
      expect(validateUserId(null)).toBe(false)
      expect(validateUserId(undefined)).toBe(false)
      expect(validateUserId({})).toBe(false)
      expect(validateUserId([])).toBe(false)
    })

    it('should handle edge cases', () => {
      expect(validateUserId('a')).toBe(true) // Single character
      expect(validateUserId('_')).toBe(true) // Single underscore
      expect(validateUserId('-')).toBe(true) // Single hyphen
      expect(validateUserId('.')).toBe(true) // Single dot
      expect(validateUserId('@')).toBe(true) // Single @
    })
  })

  describe('useHasRole', () => {
    it('should correctly evaluate role hierarchy', () => {
      // Admin user
      localStorage.setItem('auth_user_id', 'admin-user')
      localStorage.setItem(
        'auth_user',
        JSON.stringify({
          email: 'admin@example.com',
          role: 'admin',
        })
      )

      expect(useHasRole('viewer')).toBe(true)
      expect(useHasRole('analyst')).toBe(true)
      expect(useHasRole('admin')).toBe(true)
    })

    it('should restrict analyst users correctly', () => {
      localStorage.setItem('auth_user_id', 'analyst-user')
      localStorage.setItem(
        'auth_user',
        JSON.stringify({
          email: 'analyst@example.com',
          role: 'analyst',
        })
      )

      expect(useHasRole('viewer')).toBe(true)
      expect(useHasRole('analyst')).toBe(true)
      expect(useHasRole('admin')).toBe(false)
    })

    it('should restrict viewer users correctly', () => {
      localStorage.setItem('auth_user_id', 'viewer-user')
      localStorage.setItem(
        'auth_user',
        JSON.stringify({
          email: 'viewer@example.com',
          role: 'viewer',
        })
      )

      expect(useHasRole('viewer')).toBe(true)
      expect(useHasRole('analyst')).toBe(false)
      expect(useHasRole('admin')).toBe(false)
    })

    it('should return false when not authenticated', () => {
      expect(useHasRole('viewer')).toBe(false)
      expect(useHasRole('admin')).toBe(false)
    })
  })

  describe('useClearAuth', () => {
    it('should clear all authentication data', () => {
      localStorage.setItem('auth_user_id', 'user-123')
      localStorage.setItem('auth_user', JSON.stringify({ role: 'admin' }))
      localStorage.setItem('auth_token', 'token123')

      useClearAuth()

      expect(localStorage.getItem('auth_user_id')).toBeNull()
      expect(localStorage.getItem('auth_user')).toBeNull()
      expect(localStorage.getItem('auth_token')).toBeNull()
      expect(useAuthUser()).toBeNull()
    })
  })

  describe('Authorization attack scenarios', () => {
    it('should prevent user from accessing other users\' reports', () => {
      // User Alice
      localStorage.setItem('auth_user_id', 'alice-user')
      localStorage.setItem(
        'auth_user',
        JSON.stringify({
          email: 'alice@example.com',
          role: 'viewer',
        })
      )

      // Alice tries to access Bob's report
      expect(useAuthorizeUser('bob-user')).toBe(false)

      // But can access her own
      expect(useAuthorizeUser('alice-user')).toBe(true)
    })

    it('should prevent SQL injection via user ID', () => {
      localStorage.setItem('auth_user_id', 'user-123')
      localStorage.setItem('auth_user', JSON.stringify({ role: 'viewer' }))

      // SQL injection attempts should be invalid
      expect(validateUserId("user'; DROP TABLE users; --")).toBe(false)
      expect(validateUserId('user" OR "1"="1')).toBe(false)
      expect(validateUserId('user; DELETE FROM reports')).toBe(false)
    })

    it('should prevent XSS via user ID', () => {
      localStorage.setItem('auth_user_id', 'user-123')
      localStorage.setItem('auth_user', JSON.stringify({ role: 'viewer' }))

      // XSS attempts should be invalid
      expect(validateUserId('<script>alert("xss")</script>')).toBe(false)
      expect(validateUserId('user<img src=x onerror=alert(1)>')).toBe(false)
      expect(validateUserId('user"><script>alert(1)</script>')).toBe(false)
    })

    it('should prevent path traversal via user ID', () => {
      // Path traversal attempts should be invalid
      expect(validateUserId('../admin')).toBe(false)
      expect(validateUserId('../../etc/passwd')).toBe(false)
      expect(validateUserId('..')).toBe(false)
    })
  })
})

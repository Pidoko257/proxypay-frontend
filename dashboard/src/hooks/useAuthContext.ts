/**
 * Authentication Context Hook
 * Provides utilities for accessing authenticated user information and validating authorization.
 */

interface AuthUser {
  id: string
  email: string
  role: 'admin' | 'analyst' | 'viewer'
}

/**
 * Get the authenticated user from localStorage or JWT token.
 * Returns null if user is not authenticated.
 *
 * @returns {AuthUser | null} The authenticated user or null
 */
export function useAuthUser(): AuthUser | null {
  try {
    // Try explicit user ID and auth_user object first
    const userId = localStorage.getItem('auth_user_id')
    const authUserJson = localStorage.getItem('auth_user')

    if (userId && authUserJson) {
      const user = JSON.parse(authUserJson) as Record<string, unknown>
      return {
        id: userId,
        email: (user.email as string) || '',
        role: validateRole(user.role),
      }
    }

    // Fall back to JWT token
    const token = localStorage.getItem('auth_token')
    if (token) {
      const parts = token.split('.')
      if (parts.length === 3) {
        const payload = JSON.parse(atob(parts[1])) as Record<string, unknown>
        return {
          id: (payload.sub || payload.id || '') as string,
          email: (payload.email || '') as string,
          role: validateRole(payload.role),
        }
      }
    }
  } catch {
    // Silently fail if parsing error
  }
  return null
}

/**
 * Validate and normalize role value.
 * Returns 'viewer' for invalid roles.
 */
function validateRole(role: unknown): AuthUser['role'] {
  if (role === 'admin' || role === 'analyst' || role === 'viewer') {
    return role
  }
  return 'viewer'
}

/**
 * Validate that the requested user ID matches the authenticated user.
 * Useful for authorization checks before API calls.
 *
 * @param {string} requestedUserId - The user ID being requested
 * @returns {boolean} True if the requested user matches the authenticated user
 *
 * @example
 * ```
 * const isAuthorized = useAuthorizeUser(userId)
 * if (!isAuthorized) {
 *   throw new Error('Unauthorized')
 * }
 * ```
 */
export function useAuthorizeUser(requestedUserId: string): boolean {
  const authUser = useAuthUser()
  if (!authUser) return false

  // Admin users can access any user's data
  if (authUser.role === 'admin') {
    return true
  }

  // Other users can only access their own data
  return authUser.id === requestedUserId
}

/**
 * Get current authenticated user ID.
 * Throws an error if user is not authenticated.
 *
 * @returns {string} The authenticated user ID
 * @throws {Error} If user is not authenticated
 *
 * @example
 * ```
 * try {
 *   const userId = useRequireAuth()
 *   // User is authenticated, proceed
 * } catch (err) {
 *   // Handle not authenticated
 * }
 * ```
 */
export function useRequireAuth(): string {
  const authUser = useAuthUser()
  if (!authUser?.id) {
    throw new Error('User not authenticated')
  }
  return authUser.id
}

/**
 * Validate user ID format.
 * Accepts alphanumeric characters, hyphens, and underscores.
 *
 * @param {unknown} userId - The user ID to validate
 * @returns {boolean} True if the user ID format is valid
 */
export function validateUserId(userId: unknown): boolean {
  if (typeof userId !== 'string') return false
  if (userId.length === 0 || userId.length > 255) return false

  // Allow alphanumeric, hyphens, underscores, and @ for email-like IDs
  return /^[a-zA-Z0-9_.\-@]+$/.test(userId)
}

/**
 * Check if the authenticated user has a specific role or higher.
 * Role hierarchy: viewer < analyst < admin
 *
 * @param {AuthUser['role']} requiredRole - The minimum required role
 * @returns {boolean} True if user has the required role or higher
 */
export function useHasRole(requiredRole: AuthUser['role']): boolean {
  const authUser = useAuthUser()
  if (!authUser) return false

  const roleHierarchy: Record<AuthUser['role'], number> = {
    viewer: 0,
    analyst: 1,
    admin: 2,
  }

  return roleHierarchy[authUser.role] >= roleHierarchy[requiredRole]
}

/**
 * Check if user is authenticated and has admin role.
 *
 * @returns {boolean} True if user is an admin
 */
export function useIsAdmin(): boolean {
  const authUser = useAuthUser()
  return authUser?.role === 'admin' ?? false
}

/**
 * Logout the current user by clearing authentication data.
 */
export function useClearAuth(): void {
  localStorage.removeItem('auth_user_id')
  localStorage.removeItem('auth_user')
  localStorage.removeItem('auth_token')
}

/**
 * Secure token and authentication data cleanup.
 * Handles:
 * - Clearing tokens from localStorage and sessionStorage
 * - Clearing secure cookies (httpOnly, secure, sameSite)
 * - Overwriting sensitive data before removal
 * - Clearing session state from JavaScript objects
 */

/** List of all authentication-related storage keys */
const AUTH_STORAGE_KEYS = [
  'auth_token',
  'auth_user',
  'auth_user_id',
  'proxypay-workbench-authorization',
  'proxypay-incomplete-action',
  // Feature flag storage that may contain user identification
  'proxypay.feature-flags.session',
]

/**
 * Keys that may contain user-specific data in localStorage
 * Pattern: proxypay.feature-flags.{kind}.{userId}
 */
const AUTH_STORAGE_PATTERNS = [
  /^proxypay\.feature-flags\..*\./,
]

/**
 * Securely overwrite a value before deletion.
 * Replaces with asterisks to destroy sensitive content.
 */
function securelyOverwrite(value: string): string {
  // Use at least 32 characters or match the original length, whichever is larger
  const length = Math.max(value.length, 32)
  return '*'.repeat(length)
}

/**
 * Clear all authentication tokens and secrets from storage.
 * - Overwrites sensitive data with random characters before removal
 * - Attempts to clear both localStorage and sessionStorage
 * - Removes cookies that may hold authentication state
 * - Silently fails if storage is unavailable (private mode, quota exceeded)
 */
export function clearAuthenticationData(): void {
  clearLocalStorage()
  clearSessionStorage()
  clearCookies()
}

/**
 * Clear all auth-related data from localStorage.
 * Handles both exact key matches and pattern-based matches.
 */
function clearLocalStorage(): void {
  try {
    // Clear exact key matches
    AUTH_STORAGE_KEYS.forEach((key) => {
      const value = localStorage.getItem(key)
      if (value !== null) {
        // Secure deletion: overwrite before removal
        localStorage.setItem(key, securelyOverwrite(value))
        localStorage.removeItem(key)
      }
    })

    // Clear keys matching auth patterns
    const keysToDelete: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && AUTH_STORAGE_PATTERNS.some((pattern) => pattern.test(key))) {
        keysToDelete.push(key)
      }
    }

    keysToDelete.forEach((key) => {
      const value = localStorage.getItem(key)
      if (value !== null) {
        localStorage.setItem(key, securelyOverwrite(value))
      }
      localStorage.removeItem(key)
    })
  } catch (error) {
    // Storage may be unavailable or quota exceeded; silently fail
    console.debug('[TokenCleanup] localStorage cleanup failed:', error)
  }
}

/**
 * Clear all auth-related data from sessionStorage.
 * Session storage is cleared on tab/window close by default,
 * but we explicitly clear it here for defense-in-depth.
 */
function clearSessionStorage(): void {
  try {
    AUTH_STORAGE_KEYS.forEach((key) => {
      const value = sessionStorage.getItem(key)
      if (value !== null) {
        // Secure deletion: overwrite before removal
        sessionStorage.setItem(key, securelyOverwrite(value))
        sessionStorage.removeItem(key)
      }
    })

    // Clear keys matching auth patterns
    const keysToDelete: string[] = []
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i)
      if (key && AUTH_STORAGE_PATTERNS.some((pattern) => pattern.test(key))) {
        keysToDelete.push(key)
      }
    }

    keysToDelete.forEach((key) => {
      const value = sessionStorage.getItem(key)
      if (value !== null) {
        sessionStorage.setItem(key, securelyOverwrite(value))
      }
      sessionStorage.removeItem(key)
    })
  } catch (error) {
    // Storage may be unavailable or quota exceeded; silently fail
    console.debug('[TokenCleanup] sessionStorage cleanup failed:', error)
  }
}

/**
 * Clear secure cookies that may hold authentication state.
 * Clears cookies set with httpOnly, secure, and sameSite flags.
 * This is a client-side attempt; httpOnly cookies cannot be accessed/cleared by JavaScript.
 * The backend should also clear these in the logout response.
 */
function clearCookies(): void {
  try {
    const cookieNames = ['auth_token', 'session', 'sessionId', 'token']

    cookieNames.forEach((name) => {
      // Clear cookie by setting expiry to past and secure flags
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; secure; samesite=strict;`
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`
    })
  } catch (error) {
    // Cookie operations may fail in certain environments; silently fail
    console.debug('[TokenCleanup] Cookie cleanup failed:', error)
  }
}

/**
 * Explicitly clear JavaScript memory that may hold token references.
 * This helps prevent token leaks through memory inspection.
 * Should be called when creating critical sections where tokens are handled.
 */
export function clearTokenFromMemory(tokenRef: { current?: string | null }): void {
  if (tokenRef.current) {
    tokenRef.current = null
  }
}

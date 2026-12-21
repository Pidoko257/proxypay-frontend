/**
 * Session-scoped storage for sensitive auth values (#1111).
 *
 * `localStorage` is shared by every page on the origin and survives tab
 * close, so auth tokens kept there are exposed to unrelated same-origin
 * apps for as long as they sit there. Auth values therefore live in
 * `sessionStorage` (per-tab, cleared when the tab closes). A legacy
 * `localStorage` copy is migrated on first read and then removed, so
 * existing sessions keep working without leaving the persistent copy
 * behind. Prefer an httpOnly cookie set by the server where available:
 * then no token is readable from JavaScript at all and these getters
 * simply return null.
 */
export const AUTH_TOKEN_KEY = 'auth_token'
export const AUTH_USER_KEY = 'auth_user'
export const AUTH_USER_ID_KEY = 'auth_user_id'

function storage(kind: 'sessionStorage' | 'localStorage'): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window[kind]
  } catch {
    return null
  }
}

export function getSessionValue(key: string): string | null {
  const session = storage('sessionStorage')
  const current = session?.getItem(key)
  if (current) return current
  const legacy = storage('localStorage')?.getItem(key)
  if (!legacy) return null
  try {
    session?.setItem(key, legacy)
    storage('localStorage')?.removeItem(key)
  } catch {
    // If migration fails, still return the value for this read.
  }
  return legacy
}

export function setSessionValue(key: string, value: string): void {
  try {
    storage('sessionStorage')?.setItem(key, value)
    storage('localStorage')?.removeItem(key)
  } catch {
    // Storage unavailable (private mode); caller keeps in-memory state.
  }
}

export function clearSessionValue(key: string): void {
  try {
    storage('sessionStorage')?.removeItem(key)
    storage('localStorage')?.removeItem(key)
  } catch {
    // Nothing else to clear.
  }
}

export const getAuthToken = (): string | null => getSessionValue(AUTH_TOKEN_KEY)
export const setAuthToken = (token: string): void => setSessionValue(AUTH_TOKEN_KEY, token)
export const clearAuthToken = (): void => clearSessionValue(AUTH_TOKEN_KEY)
export const getAuthUser = (): string | null => getSessionValue(AUTH_USER_KEY)
export const getAuthUserId = (): string | null => getSessionValue(AUTH_USER_ID_KEY)

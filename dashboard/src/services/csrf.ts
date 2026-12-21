/**
 * CSRF protection helpers (#1112).
 *
 * Double-submit pattern: the token is sent as the `X-CSRF-Token` header on
 * every state-changing request and as a hidden `_csrf` field in forms, and
 * mirrored in a `XSRF-TOKEN` cookie (SameSite=Strict) so the server can
 * compare header/field against the cookie. If the server sets its own
 * `XSRF-TOKEN`/`csrf_token` cookie or a `<meta name="csrf-token">`, that
 * server-issued value is preferred and never overwritten. The server must
 * still validate the token on state-changing endpoints; this module only
 * guarantees the client always presents it.
 */
export const CSRF_HEADER = 'X-CSRF-Token'
export const CSRF_FIELD = '_csrf'
const CSRF_COOKIE_NAMES = ['XSRF-TOKEN', 'csrf_token', '_csrf']
const CSRF_STORAGE_KEY = 'proxypay.csrf-token'
const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export function isStateChangingMethod(method?: string | null): boolean {
  return STATE_CHANGING_METHODS.has((method ?? 'GET').toUpperCase())
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  for (const part of document.cookie.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name && rest.length > 0) {
      try {
        return decodeURIComponent(rest.join('='))
      } catch {
        return rest.join('=')
      }
    }
  }
  return null
}

export function getCsrfToken(): string | null {
  for (const name of CSRF_COOKIE_NAMES) {
    const fromCookie = readCookie(name)
    if (fromCookie) return fromCookie
  }
  if (typeof document !== 'undefined') {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
    if (meta?.content) return meta.content
  }
  try {
    return sessionStorage.getItem(CSRF_STORAGE_KEY)
  } catch {
    return null
  }
}

function generateToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function ensureCsrfToken(): string {
  const existing = getCsrfToken()
  if (existing) return existing
  const token = generateToken()
  try {
    sessionStorage.setItem(CSRF_STORAGE_KEY, token)
  } catch {
    // Storage unavailable; the cookie below still carries the token.
  }
  if (typeof document !== 'undefined') {
    const secure =
      typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `XSRF-TOKEN=${encodeURIComponent(token)}; Path=/; SameSite=Strict${secure}`
  }
  return token
}

/** Header to merge into a request, empty for safe (read-only) methods. */
export function csrfHeaders(method?: string | null): Record<string, string> {
  return isStateChangingMethod(method) ? { [CSRF_HEADER]: ensureCsrfToken() } : {}
}

/** Props for the hidden CSRF field every form should render. */
export function csrfFieldProps(): { type: 'hidden'; name: string; value: string } {
  return { type: 'hidden', name: CSRF_FIELD, value: ensureCsrfToken() }
}

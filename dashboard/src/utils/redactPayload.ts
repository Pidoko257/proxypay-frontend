/**
 * redactPayload — Issue #1109
 * Deep-copies a payload with sensitive fields replaced, so interceptor
 * logs never store credentials or secrets (in memory, localStorage or exports).
 */
const SENSITIVE_KEY =
  /(pass(word|code)?|secret|token|api[-_]?key|authorization|auth|credential|private[-_]?key|seed|mnemonic|cookie|session|signature|otp|pin|cvv|card|account[-_]?number|iban|ssn)/i

export const REDACTED = '[REDACTED]'

export function redactPayload<T>(value: T, depth = 0): T {
  if (depth > 8) return REDACTED as T
  if (Array.isArray(value)) {
    return value.map((item) => redactPayload(item, depth + 1)) as T
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SENSITIVE_KEY.test(key) ? REDACTED : redactPayload(val, depth + 1)
    }
    return out as T
  }
  return value
}

/** Redact sensitive query-string values in a logged URL. */
export function redactUrl(url: string): string {
  try {
    const parsed = new URL(url, 'http://localhost')
    let changed = false
    for (const key of [...parsed.searchParams.keys()]) {
      if (SENSITIVE_KEY.test(key)) {
        parsed.searchParams.set(key, REDACTED)
        changed = true
      }
    }
    if (!changed) return url
    return url.startsWith('http') ? parsed.toString() : `${parsed.pathname}${parsed.search}`
  } catch {
    return url
  }
}

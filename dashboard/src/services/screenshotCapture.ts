/**
 * screenshotCapture — Issue #628
 *
 * Captures a simplified visual representation of the current page using the
 * native Canvas API (no third-party dependencies). Stores captures in
 * localStorage keyed by error ID with a 7-day TTL.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ScreenshotMetadata {
  errorId: string
  dataUrl: string
  timestamp: string
  url: string
  userAgent: string
}

interface StoredEntry {
  dataUrl: string
  timestamp: string
  url: string
  userAgent: string
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const KEY_PREFIX = 'proxypay-screenshot-'
const MAX_DIMENSION = 1280

// ---------------------------------------------------------------------------
// captureScreenshot
// ---------------------------------------------------------------------------

/**
 * Find the transaction element to crop to (#1108). Error screenshots must
 * never include the whole page, which can contain unrelated user data.
 */
export function findTransactionElement(): Element | null {
  if (typeof document === 'undefined') return null
  return document.querySelector(
    [
      '[data-transaction-id]',
      '[data-testid="transaction-details"]',
      '.transaction-drawer.open',
      '[aria-label="Transaction Details"]',
    ].join(', '),
  )
}

/**
 * Captures a simplified visual representation cropped to a single
 * transaction element (#1108).
 *
 * The canvas is sized from the element's `getBoundingClientRect()` and only
 * that element's subtree is painted, offset so the element fills the canvas.
 * When no transaction element is available this returns an empty string
 * rather than falling back to a full-page capture.
 *
 * Returns a base64-encoded PNG data URL, or '' when there is nothing safe
 * to capture.
 */
export async function captureScreenshot(
  target?: Element | null,
): Promise<string> {
  return new Promise<string>((resolve) => {
    const element = target ?? findTransactionElement()
    if (!element) {
      resolve('')
      return
    }

    const targetRect = element.getBoundingClientRect()
    if (targetRect.width < 4 || targetRect.height < 4) {
      resolve('')
      return
    }

    const scale = Math.min(
      1,
      MAX_DIMENSION / targetRect.width,
      MAX_DIMENSION / targetRect.height,
    )
    const w = Math.max(1, Math.round(targetRect.width * scale))
    const h = Math.max(1, Math.round(targetRect.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      resolve('')
      return
    }

    // Background
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(0, 0, w, h)

    // Clip to the transaction element so nothing outside it can be painted.
    ctx.beginPath()
    ctx.rect(0, 0, w, h)
    ctx.clip()

    // Walk only the transaction element's subtree, translating coordinates
    // so the element's top-left corner is the canvas origin.
    const walk = (node: Element, depth: number) => {
      if (depth > 4) return

      const rect = node.getBoundingClientRect()
      if (rect.width < 4 || rect.height < 4) return

      const x = Math.round((rect.left - targetRect.left) * scale)
      const y = Math.round((rect.top - targetRect.top) * scale)
      const ew = Math.round(rect.width * scale)
      const eh = Math.round(rect.height * scale)

      if (x + ew < 0 || y + eh < 0 || x > w || y > h) return

      const tag = node.tagName.toLowerCase()
      const alpha = Math.max(0.06, 0.18 - depth * 0.03)

      if (['header', 'nav'].includes(tag)) {
        ctx.fillStyle = `rgba(46, 133, 85, ${alpha})`
      } else if (['main', 'section', 'article'].includes(tag)) {
        ctx.fillStyle = `rgba(59, 130, 246, ${alpha})`
      } else if (['button'].includes(tag)) {
        ctx.fillStyle = `rgba(245, 158, 11, ${alpha})`
      } else if (['h1', 'h2', 'h3', 'h4'].includes(tag)) {
        ctx.fillStyle = `rgba(100, 116, 139, ${alpha + 0.1})`
      } else {
        ctx.fillStyle = `rgba(148, 163, 184, ${alpha})`
      }

      ctx.fillRect(x, y, ew, eh)

      if (depth <= 2) {
        ctx.strokeStyle = `rgba(100, 116, 139, ${alpha})`
        ctx.lineWidth = 1
        ctx.strokeRect(x, y, ew, eh)
      }

      for (const child of node.children) {
        walk(child, depth + 1)
      }
    }

    walk(element, 0)

    // Overlay watermark text inside the cropped region
    ctx.fillStyle = 'rgba(100, 116, 139, 0.5)'
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(
      `ProxyPay Error Capture — ${new Date().toISOString()}`,
      8,
      h - 6,
    )

    resolve(canvas.toDataURL('image/png'))
  })
}

// ---------------------------------------------------------------------------
// storeScreenshot
// ---------------------------------------------------------------------------

/**
 * Stores a screenshot data URL in localStorage with metadata.
 */
export function storeScreenshot(errorId: string, dataUrl: string): void {
  const entry: StoredEntry = {
    dataUrl,
    timestamp: new Date().toISOString(),
    // Path only: query strings can carry unrelated user data (#1108).
    url: typeof window !== 'undefined' ? window.location.pathname : '',
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
  }
  try {
    localStorage.setItem(`${KEY_PREFIX}${errorId}`, JSON.stringify(entry))
  } catch {
    // Quota exceeded — clean up old entries and retry once
    cleanupOldScreenshots(1)
    try {
      localStorage.setItem(`${KEY_PREFIX}${errorId}`, JSON.stringify(entry))
    } catch {
      // Still can't store — silently fail
    }
  }
}

// ---------------------------------------------------------------------------
// getScreenshot
// ---------------------------------------------------------------------------

/**
 * Retrieves a stored screenshot by error ID. Returns null if not found.
 */
export function getScreenshot(errorId: string): ScreenshotMetadata | null {
  try {
    const raw = localStorage.getItem(`${KEY_PREFIX}${errorId}`)
    if (!raw) return null
    const entry = JSON.parse(raw) as StoredEntry
    return { errorId, ...entry }
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// cleanupOldScreenshots
// ---------------------------------------------------------------------------

/**
 * Removes all stored screenshots older than `maxAgeDays` days.
 */
export function cleanupOldScreenshots(maxAgeDays = 7): void {
  const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000
  const keysToRemove: string[] = []

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key?.startsWith(KEY_PREFIX)) continue
    try {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const entry = JSON.parse(raw) as StoredEntry
      if (new Date(entry.timestamp).getTime() < cutoff) {
        keysToRemove.push(key)
      }
    } catch {
      // Corrupt entry — remove it
      keysToRemove.push(key ?? '')
    }
  }

  for (const key of keysToRemove) {
    localStorage.removeItem(key)
  }
}

// ---------------------------------------------------------------------------
// listScreenshots
// ---------------------------------------------------------------------------

/**
 * Returns metadata for all stored screenshots, newest first.
 */
export function listScreenshots(): Omit<ScreenshotMetadata, 'dataUrl'>[] {
  const results: Omit<ScreenshotMetadata, 'dataUrl'>[] = []

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key?.startsWith(KEY_PREFIX)) continue
    const errorId = key.slice(KEY_PREFIX.length)
    try {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const entry = JSON.parse(raw) as StoredEntry
      results.push({
        errorId,
        timestamp: entry.timestamp,
        url: entry.url,
        userAgent: entry.userAgent,
      })
    } catch {
      // Skip corrupt entries
    }
  }

  return results.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  )
}

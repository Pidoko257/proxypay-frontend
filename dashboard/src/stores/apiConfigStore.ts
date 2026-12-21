/**
 * API Config Store — Issue #598
 *
 * Manages the API base URL and environment selection. Persists to localStorage.
 *
 * Features
 * ─────────
 * • Predefined development / staging / production environments.
 * • Custom URL override with format validation.
 * • Persist selected environment across page reloads.
 * • Connectivity test before switching.
 * • Environment-specific warnings (staging, dev).
 */

import { create } from 'zustand'

// ─── Types ────────────────────────────────────────────────────────────────────

export type ApiEnvironment = 'development' | 'staging' | 'production' | 'custom'

export interface EnvironmentConfig {
  name: ApiEnvironment
  label: string
  baseUrl: string
  warning?: string
}

// ─── Constants ────────────────────────────────────────────────────────────────

export const ENVIRONMENTS: EnvironmentConfig[] = [
  {
    name: 'production',
    label: 'Production',
    baseUrl: '/api',
  },
  {
    name: 'staging',
    label: 'Staging',
    baseUrl: '/api/staging',
    warning: '⚠ You are connected to the staging environment. Data may be reset at any time.',
  },
  {
    name: 'development',
    label: 'Development',
    baseUrl: 'http://localhost:3000/api',
    warning: '🛠 Development environment — not for production use.',
  },
  {
    name: 'custom',
    label: 'Custom URL',
    baseUrl: '',
    warning: '⚙ Custom URL in use. Verify the endpoint is correct before proceeding.',
  },
]

const STORAGE_KEY = 'proxypay-api-config'

/**
 * Hardcoded API base URL (#1114). The effective endpoint is fixed in code:
 * it cannot be overridden by URL query parameters, persisted config, or a
 * custom-URL setting, so a crafted link cannot point the dashboard (and its
 * credentials) at a spoofed API.
 */
export const API_BASE_URL = '/api'

const API_OVERRIDE_PARAMS = [
  'api',
  'apiUrl',
  'api_url',
  'apiBaseUrl',
  'api_base_url',
  'baseUrl',
  'base_url',
  'serverUrl',
  'server_url',
]

/** Remove any API-override query parameters from the address bar. */
function stripApiOverrideParams(): void {
  if (typeof window === 'undefined') return
  try {
    const params = new URLSearchParams(window.location.search)
    let changed = false
    for (const name of API_OVERRIDE_PARAMS) {
      if (params.has(name)) {
        params.delete(name)
        changed = true
      }
    }
    if (changed) {
      const query = params.toString()
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`,
      )
    }
  } catch {
    // Ignore malformed URLs; the hardcoded base URL still applies.
  }
}

// ─── Validation ───────────────────────────────────────────────────────────────

export function isValidApiUrl(url: string): boolean {
  const value = url.trim()
  if (!value || /\s/.test(value) || value.includes('\\')) return false
  // Root-relative paths (e.g. /api) are valid; protocol-relative
  // URLs (//host) are not, as they silently point at another origin.
  if (value.startsWith('/')) return !value.startsWith('//')
  try {
    const parsed = new URL(value)
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname.length > 0 &&
      !parsed.username &&
      !parsed.password
    )
  } catch {
    return false
  }
}

// ─── Persistence helpers ──────────────────────────────────────────────────────

interface PersistedConfig {
  environment: ApiEnvironment
  customUrl: string
}

function loadConfig(): PersistedConfig {
  try {
    const raw =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(STORAGE_KEY)
        : null
    if (!raw) return { environment: 'production', customUrl: '' }
    const parsed = JSON.parse(raw) as Partial<PersistedConfig>
    return {
      environment: parsed.environment ?? 'production',
      customUrl:
        parsed.customUrl && isValidApiUrl(parsed.customUrl)
          ? parsed.customUrl.trim()
          : '',
    }
  } catch {
    return { environment: 'production', customUrl: '' }
  }
}

function saveConfig(config: PersistedConfig): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
    }
  } catch {
    // ignore
  }
}

// ─── Store ────────────────────────────────────────────────────────────────────

interface ApiConfigStore {
  environment: ApiEnvironment
  customUrl: string
  /** True while a connectivity test is running */
  testing: boolean
  /** Result of the last connectivity test */
  testResult: 'ok' | 'error' | null
  testError: string | null

  /** Switch to a predefined or custom environment. */
  setEnvironment: (env: ApiEnvironment) => void

  /** Update the custom URL (only relevant when environment === 'custom'). */
  setCustomUrl: (url: string) => void

  /** Returns the effective base URL for the active environment. */
  getEffectiveBaseUrl: () => string

  /** Returns the warning for the current environment (if any). */
  getWarning: () => string | undefined

  /** Test connectivity against the effective base URL. */
  testConnectivity: () => Promise<void>
}

stripApiOverrideParams()
const persisted = loadConfig()

export const useApiConfigStore = create<ApiConfigStore>((set, get) => ({
  environment: persisted.environment,
  customUrl: persisted.customUrl,
  testing: false,
  testResult: null,
  testError: null,

  setEnvironment: (env) => {
    const customUrl = get().customUrl
    saveConfig({ environment: env, customUrl })
    set({ environment: env, testResult: null, testError: null })
  },

  setCustomUrl: (url) => {
    // Never persist an invalid URL, even if a caller bypasses the form.
    if (!isValidApiUrl(url)) return
    const customUrl = url.trim()
    const environment = get().environment
    saveConfig({ environment, customUrl })
    set({ customUrl, testResult: null, testError: null })
  },

  getEffectiveBaseUrl: () => {
    // #1114: hardcoded in code. Environment/custom-URL state and any URL
    // query parameter must never change where API requests (and credentials)
    // are sent.
    return API_BASE_URL
  },

  getWarning: () => {
    const { environment } = get()
    return ENVIRONMENTS.find((e) => e.name === environment)?.warning
  },

  testConnectivity: async () => {
    const base = get().getEffectiveBaseUrl()
    const healthUrl = base.endsWith('/')
      ? `${base}health`
      : `${base}/health`

    set({ testing: true, testResult: null, testError: null })

    try {
      const response = await fetch(healthUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(8000),
      })
      if (response.ok) {
        set({ testing: false, testResult: 'ok', testError: null })
      } else {
        set({
          testing: false,
          testResult: 'error',
          testError: `Server responded with ${response.status} ${response.statusText}`,
        })
      }
    } catch (err) {
      set({
        testing: false,
        testResult: 'error',
        testError: err instanceof Error ? err.message : 'Connection failed',
      })
    }
  },
}))

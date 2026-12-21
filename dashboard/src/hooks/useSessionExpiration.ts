import { useCallback, useEffect, useState } from 'react'
import { proxyPayAPI } from '../services/api'
import { clearAuthenticationData } from '../auth/tokenCleanup'
import { clearAuthToken, getAuthToken, setAuthToken } from '../auth/sessionToken'

const WARNING_WINDOW_MS = 5 * 60 * 1000
const AUTHORIZATION_STORAGE_KEY = 'proxypay-workbench-authorization'

interface SessionState {
  expiresAt: number | null
  showWarning: boolean
  secondsRemaining: number
}

function decodeBase64Payload(payload: string): string {
  const padded = payload.padEnd(Math.ceil(payload.length / 4) * 4, '=')
  return atob(padded)
}

function getTokenExpiration(token: string | null): number | null {
  if (!token) return null

  try {
    const payload = JSON.parse(decodeBase64Payload(token.split('.')[1])) as { exp?: number }
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null
  } catch {
    return null
  }
}

function clearAuthorizationSecrets() {
  try {
    sessionStorage.removeItem(AUTHORIZATION_STORAGE_KEY)
  } catch {
    // Storage may be unavailable (private mode); nothing to clear.
  }
}

export function useSessionExpiration(onExpired: () => void) {
  const [session, setSession] = useState<SessionState>(() => {
    const expiresAt = getTokenExpiration(getAuthToken())
    return {
      expiresAt,
      showWarning: false,
      secondsRemaining: expiresAt
        ? Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000))
        : 0,
    }
  })

  const signOut = useCallback(() => {
    clearAuthToken()
    clearAuthenticationData()
    sessionStorage.removeItem('proxypay-incomplete-action')
    clearAuthorizationSecrets()
    onExpired()
  }, [onExpired])

  const extendSession = useCallback(async () => {
    try {
      const token = await proxyPayAPI.refreshSession()
      if (token) setAuthToken(token)
      const expiresAt = getTokenExpiration(token)
      setSession({
        expiresAt,
        showWarning: false,
        secondsRemaining: expiresAt
          ? Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000))
          : 0,
      })
    } catch {
      signOut()
    }
  }, [signOut])

  useEffect(() => {
    if (!session.expiresAt) return

    const interval = window.setInterval(() => {
      const millisecondsRemaining = session.expiresAt! - Date.now()
      if (millisecondsRemaining <= 0) {
        window.clearInterval(interval)
        signOut()
        return
      }

      setSession((current) => ({
        ...current,
        showWarning: millisecondsRemaining <= WARNING_WINDOW_MS,
        secondsRemaining: Math.ceil(millisecondsRemaining / 1000),
      }))
    }, 1000)

    return () => window.clearInterval(interval)
  }, [session.expiresAt, signOut])

  return { ...session, extendSession, signOut }
}

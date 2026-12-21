import { beforeEach, describe, expect, it } from 'vitest'
import { clearAuthToken, getAuthToken, setAuthToken } from '../sessionToken'

describe('session-scoped auth token (#1111)', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('stores the token in sessionStorage, not localStorage', () => {
    setAuthToken('abc')
    expect(sessionStorage.getItem('auth_token')).toBe('abc')
    expect(localStorage.getItem('auth_token')).toBeNull()
    expect(getAuthToken()).toBe('abc')
  })

  it('migrates a legacy localStorage token and removes the persistent copy', () => {
    localStorage.setItem('auth_token', 'legacy')
    expect(getAuthToken()).toBe('legacy')
    expect(sessionStorage.getItem('auth_token')).toBe('legacy')
    expect(localStorage.getItem('auth_token')).toBeNull()
  })

  it('clears both storages on sign-out', () => {
    setAuthToken('abc')
    localStorage.setItem('auth_token', 'legacy')
    clearAuthToken()
    expect(getAuthToken()).toBeNull()
  })
})

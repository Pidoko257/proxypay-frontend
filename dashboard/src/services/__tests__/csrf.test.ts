import { beforeEach, describe, expect, it } from 'vitest'
import { csrfFieldProps, csrfHeaders, ensureCsrfToken, isStateChangingMethod } from '../csrf'

describe('csrf helpers (#1112)', () => {
  beforeEach(() => {
    sessionStorage.clear()
    document.cookie = 'XSRF-TOKEN=; Path=/; Max-Age=0'
  })

  it('only treats POST/PUT/PATCH/DELETE as state-changing', () => {
    expect(isStateChangingMethod('POST')).toBe(true)
    expect(isStateChangingMethod('delete')).toBe(true)
    expect(isStateChangingMethod('GET')).toBe(false)
    expect(isStateChangingMethod(undefined)).toBe(false)
  })

  it('adds X-CSRF-Token to state-changing requests only', () => {
    expect(csrfHeaders('GET')).toEqual({})
    const headers = csrfHeaders('POST')
    expect(headers['X-CSRF-Token']).toMatch(/^[0-9a-f]{64}$/)
    // Same token is reused, and mirrored in the double-submit cookie.
    expect(csrfHeaders('PUT')['X-CSRF-Token']).toBe(headers['X-CSRF-Token'])
    expect(document.cookie).toContain(`XSRF-TOKEN=${headers['X-CSRF-Token']}`)
  })

  it('prefers a server-issued cookie token', () => {
    document.cookie = 'XSRF-TOKEN=server-issued; Path=/'
    expect(ensureCsrfToken()).toBe('server-issued')
  })

  it('exposes a hidden form field carrying the token', () => {
    const field = csrfFieldProps()
    expect(field).toEqual({ type: 'hidden', name: '_csrf', value: ensureCsrfToken() })
  })
})

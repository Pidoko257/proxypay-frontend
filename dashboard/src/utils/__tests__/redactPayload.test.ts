import { redactPayload, redactUrl, REDACTED } from '../redactPayload'

describe('redactPayload (#1109)', () => {
  it('redacts sensitive fields at any depth without mutating input', () => {
    const input = { amount: 10, auth: { token: 'abc', nested: [{ password: 'x' }] }, headers: { Authorization: 'Bearer y' } }
    const out = redactPayload(input)
    expect(out.amount).toBe(10)
    expect(out.auth.token).toBe(REDACTED)
    expect(out.auth.nested[0].password).toBe(REDACTED)
    expect(out.headers.Authorization).toBe(REDACTED)
    expect(input.auth.token).toBe('abc')
  })
  it('redacts sensitive query params in URLs', () => {
    expect(redactUrl('/api/pay?api_key=secret&amount=5')).not.toContain('secret')
    expect(redactUrl('/api/pay?amount=5')).toBe('/api/pay?amount=5')
  })
})

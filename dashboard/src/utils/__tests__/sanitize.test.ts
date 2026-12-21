import { describe, expect, it } from 'vitest'
import { escapeHtml, safeClassToken, sanitizeApiText } from '../sanitize'

describe('sanitizeApiText (#1105)', () => {
  it('removes script blocks from API responses', () => {
    expect(sanitizeApiText('<script>alert(1)</script>REF-1')).toBe('REF-1')
  })

  it('removes iframe/object blocks and inline event handlers', () => {
    expect(sanitizeApiText('<iframe src="https://evil.example"></iframe>ok')).toBe('ok')
    expect(sanitizeApiText('<img src="x" onerror="alert(1)">')).not.toContain('onerror')
  })

  it('removes javascript: URLs', () => {
    expect(sanitizeApiText('<a href="javascript:alert(1)">pay</a>')).not.toContain('javascript:')
  })

  it('preserves ordinary references and JSON bodies', () => {
    expect(sanitizeApiText('REF-2026/001')).toBe('REF-2026/001')
    expect(sanitizeApiText('{"amount": 10, "note": "a < b"}')).toBe('{"amount": 10, "note": "a < b"}')
  })

  it('handles nullish input', () => {
    expect(sanitizeApiText(null)).toBe('')
    expect(sanitizeApiText(undefined)).toBe('')
  })
})

describe('escapeHtml (#1105)', () => {
  it('escapes markup for HTML string contexts', () => {
    expect(escapeHtml('<img src="x" onerror="alert(1)">')).toBe(
      '&lt;img src=&quot;x&quot; onerror=&quot;alert(1)&quot;&gt;',
    )
  })
})

describe('safeClassToken (#1105)', () => {
  it('keeps normal status tokens', () => {
    expect(safeClassToken('settled')).toBe('settled')
  })

  it('neutralizes attribute-breakout attempts', () => {
    expect(safeClassToken('settled" onclick="alert(1)')).toBe('settled-onclick-alert-1')
    expect(safeClassToken('')).toBe('unknown')
  })
})

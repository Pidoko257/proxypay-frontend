import { describe, it, expect } from 'vitest'
import {
  isValidISO8601,
  toFullISO8601,
  validateAndFormatDate,
  validateDateRange,
} from '../dateValidation'

describe('dateValidation', () => {
  describe('isValidISO8601', () => {
    it('accepts date-only format (YYYY-MM-DD)', () => {
      expect(isValidISO8601('2024-01-15')).toBe(true)
      expect(isValidISO8601('2024-12-31')).toBe(true)
      expect(isValidISO8601('2000-01-01')).toBe(true)
    })

    it('accepts full datetime with Z', () => {
      expect(isValidISO8601('2024-01-15T10:30:45Z')).toBe(true)
      expect(isValidISO8601('2024-01-15T00:00:00Z')).toBe(true)
    })

    it('accepts full datetime with offset', () => {
      expect(isValidISO8601('2024-01-15T10:30:45+02:00')).toBe(true)
      expect(isValidISO8601('2024-01-15T10:30:45-05:00')).toBe(true)
      expect(isValidISO8601('2024-01-15T10:30:45+0530')).toBe(true)
    })

    it('accepts space-separated datetime', () => {
      expect(isValidISO8601('2024-01-15 10:30:45')).toBe(true)
      expect(isValidISO8601('2024-01-15 10:30:45Z')).toBe(true)
    })

    it('accepts datetime with milliseconds', () => {
      expect(isValidISO8601('2024-01-15T10:30:45.123Z')).toBe(true)
    })

    it('rejects invalid dates', () => {
      expect(isValidISO8601('2024-02-30')).toBe(false) // Invalid day
      expect(isValidISO8601('2024-13-01')).toBe(false) // Invalid month
      expect(isValidISO8601('2024-00-01')).toBe(false) // Invalid month
    })

    it('rejects malformed strings', () => {
      expect(isValidISO8601('01/15/2024')).toBe(false)
      expect(isValidISO8601('2024/01/15')).toBe(false)
      expect(isValidISO8601('15-01-2024')).toBe(false)
      expect(isValidISO8601('not a date')).toBe(false)
      expect(isValidISO8601('')).toBe(false)
    })

    it('rejects null and undefined', () => {
      expect(isValidISO8601(null as any)).toBe(false)
      expect(isValidISO8601(undefined as any)).toBe(false)
    })

    it('handles whitespace', () => {
      expect(isValidISO8601('  2024-01-15  ')).toBe(true)
      expect(isValidISO8601('  2024-01-15T10:30:45Z  ')).toBe(true)
    })
  })

  describe('toFullISO8601', () => {
    it('converts date-only to UTC midnight', () => {
      expect(toFullISO8601('2024-01-15')).toBe('2024-01-15T00:00:00Z')
      expect(toFullISO8601('2024-12-31')).toBe('2024-12-31T00:00:00Z')
      expect(toFullISO8601('2000-01-01')).toBe('2000-01-01T00:00:00Z')
    })

    it('returns full ISO-8601 datetime as-is', () => {
      expect(toFullISO8601('2024-01-15T10:30:45Z')).toBe('2024-01-15T10:30:45Z')
      expect(toFullISO8601('2024-01-15T10:30:45+02:00')).toBe('2024-01-15T10:30:45+02:00')
    })

    it('throws for invalid dates', () => {
      expect(() => toFullISO8601('2024-02-30')).toThrow()
      expect(() => toFullISO8601('2024-13-01')).toThrow()
    })

    it('throws for malformed strings', () => {
      expect(() => toFullISO8601('01/15/2024')).toThrow()
      expect(() => toFullISO8601('not a date')).toThrow()
    })

    it('throws for empty string', () => {
      expect(() => toFullISO8601('')).toThrow()
    })

    it('handles whitespace', () => {
      expect(toFullISO8601('  2024-01-15  ')).toBe('2024-01-15T00:00:00Z')
    })
  })

  describe('validateAndFormatDate', () => {
    it('returns formatted date for valid input', () => {
      expect(validateAndFormatDate('2024-01-15')).toBe('2024-01-15T00:00:00Z')
    })

    it('returns undefined for empty string', () => {
      expect(validateAndFormatDate('')).toBeUndefined()
      expect(validateAndFormatDate('   ')).toBeUndefined()
    })

    it('returns undefined for null', () => {
      expect(validateAndFormatDate(null)).toBeUndefined()
    })

    it('returns undefined for undefined', () => {
      expect(validateAndFormatDate(undefined)).toBeUndefined()
    })

    it('throws for invalid dates', () => {
      expect(() => validateAndFormatDate('2024-02-30')).toThrow()
      expect(() => validateAndFormatDate('invalid')).toThrow()
    })
  })

  describe('validateDateRange', () => {
    it('accepts valid range', () => {
      const result = validateDateRange('2024-01-01', '2024-01-31')
      expect(result.startDate).toBe('2024-01-01T00:00:00Z')
      expect(result.endDate).toBe('2024-01-31T00:00:00Z')
    })

    it('accepts same start and end date', () => {
      const result = validateDateRange('2024-01-15', '2024-01-15')
      expect(result.startDate).toBe('2024-01-15T00:00:00Z')
      expect(result.endDate).toBe('2024-01-15T00:00:00Z')
    })

    it('rejects when start > end', () => {
      expect(() => validateDateRange('2024-01-31', '2024-01-01')).toThrow()
    })

    it('accepts start with no end', () => {
      const result = validateDateRange('2024-01-01', undefined)
      expect(result.startDate).toBe('2024-01-01T00:00:00Z')
      expect(result.endDate).toBeUndefined()
    })

    it('accepts end with no start', () => {
      const result = validateDateRange(undefined, '2024-01-31')
      expect(result.startDate).toBeUndefined()
      expect(result.endDate).toBe('2024-01-31T00:00:00Z')
    })

    it('accepts no dates', () => {
      const result = validateDateRange(undefined, undefined)
      expect(result.startDate).toBeUndefined()
      expect(result.endDate).toBeUndefined()
    })

    it('rejects invalid start date', () => {
      expect(() => validateDateRange('invalid', '2024-01-31')).toThrow()
    })

    it('rejects invalid end date', () => {
      expect(() => validateDateRange('2024-01-01', 'invalid')).toThrow()
    })
  })
})

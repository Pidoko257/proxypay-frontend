/**
 * Date validation and formatting utilities for API communication.
 * 
 * Ensures dates sent to the server are properly validated and formatted
 * in ISO-8601 standard format.
 */

/**
 * ISO-8601 date regex pattern:
 * - Date-only: YYYY-MM-DD
 * - Full datetime: YYYY-MM-DD[T ]HH:MM[:SS[.sss]][Z|±HH:MM|±HHMM]
 */
const ISO_8601_PATTERN =
  /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{3})?)?(?:Z|[+-](?:\d{2}:?\d{2}))?)?$/

/**
 * Validates if a string is in valid ISO-8601 format.
 * 
 * @param dateString - The date string to validate
 * @returns true if the string matches ISO-8601 format and represents a valid date
 */
export function isValidISO8601(dateString: string): boolean {
  if (!dateString || typeof dateString !== 'string') {
    return false
  }

  const trimmed = dateString.trim()
  if (!ISO_8601_PATTERN.test(trimmed)) {
    return false
  }

  // For date-only format, validate day/month ranges
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return isValidDateComponent(trimmed)
  }

  // For full datetime, Date.parse is more lenient but should work
  const date = new Date(trimmed)
  return !Number.isNaN(date.getTime())
}

/**
 * Validates day/month values are within valid ranges.
 * This helps catch invalid dates like 2024-02-30.
 */
function isValidDateComponent(dateString: string): boolean {
  const match = dateString.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return false

  const year = parseInt(match[1], 10)
  const month = parseInt(match[2], 10)
  const day = parseInt(match[3], 10)

  // Check month range
  if (month < 1 || month > 12) return false

  // Check day range
  if (day < 1 || day > 31) return false

  // Check for invalid day in specific months
  const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  
  // Add leap year day
  if (month === 2) {
    const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
    if (day > (isLeapYear ? 29 : 28)) return false
  } else if (day > daysInMonth[month - 1]) {
    return false
  }

  return true
}

/**
 * Converts a date-only string (YYYY-MM-DD) to a full ISO-8601 datetime at midnight UTC.
 * 
 * This ensures date-only strings are consistently interpreted as UTC midnight,
 * providing stable filtering behavior across timezones.
 * 
 * @param dateString - Date string in YYYY-MM-DD format
 * @returns Full ISO-8601 datetime string (e.g., "2024-01-15T00:00:00Z")
 * @throws Error if the date string is invalid
 */
export function toFullISO8601(dateString: string): string {
  if (!dateString) {
    throw new Error('Date string cannot be empty')
  }

  const trimmed = dateString.trim()

  // If it's already a full ISO-8601 datetime, return as-is
  if (trimmed.includes('T') || trimmed.includes(' ')) {
    if (!isValidISO8601(trimmed)) {
      throw new Error(`Invalid ISO-8601 format: ${dateString}`)
    }
    return trimmed
  }

  // If it's date-only (YYYY-MM-DD), validate and convert to UTC midnight
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    if (!isValidDateComponent(trimmed)) {
      throw new Error(`Invalid date: ${dateString}`)
    }
    return `${trimmed}T00:00:00Z`
  }

  throw new Error(`Invalid date format: ${dateString}. Expected YYYY-MM-DD or ISO-8601`)
}

/**
 * Validates and normalizes filter date strings for API requests.
 * 
 * Converts date-only strings to full ISO-8601 format with UTC timezone.
 * Validates that dates are in a supported format and represent valid dates.
 * 
 * @param dateString - Date string to validate and normalize
 * @returns Normalized ISO-8601 string, or null if input is empty/null
 * @throws Error if the date string is invalid
 */
export function validateAndFormatDate(dateString: string | undefined | null): string | undefined {
  if (!dateString) {
    return undefined
  }

  const trimmed = dateString.trim()
  if (trimmed === '') {
    return undefined
  }

  return toFullISO8601(trimmed)
}

/**
 * Validates a date range where both dates must be valid and start <= end.
 * 
 * @param startDate - Start date string (YYYY-MM-DD or ISO-8601)
 * @param endDate - End date string (YYYY-MM-DD or ISO-8601)
 * @returns Object with validated/normalized dates
 * @throws Error if dates are invalid or start > end
 */
export function validateDateRange(
  startDate: string | undefined | null,
  endDate: string | undefined | null
): { startDate?: string; endDate?: string } {
  const normalizedStart = validateAndFormatDate(startDate)
  const normalizedEnd = validateAndFormatDate(endDate)

  // If both dates are provided, verify start <= end
  if (normalizedStart && normalizedEnd) {
    // Parse as Date objects for comparison
    const start = new Date(normalizedStart)
    const end = new Date(normalizedEnd)

    if (start > end) {
      throw new Error(
        `Invalid date range: start date (${startDate}) must be on or before end date (${endDate})`
      )
    }
  }

  return {
    ...(normalizedStart && { startDate: normalizedStart }),
    ...(normalizedEnd && { endDate: normalizedEnd }),
  }
}

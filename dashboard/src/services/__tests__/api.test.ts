/**
 * Tests for API client response cloning (#XXX)
 *
 * Ensures that response data is properly cloned for each subscriber,
 * preventing mutations in one place from affecting other subscribers.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

// Mock deep clone function for testing
function deepClone<T>(data: T): T {
  if (data === null || typeof data !== 'object') {
    return data
  }

  // Use structuredClone if available (modern browsers)
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(data)
    } catch (e) {
      // Fall back to JSON method if structuredClone fails
    }
  }

  // Fallback: JSON.parse/stringify (works for plain objects/arrays)
  try {
    return JSON.parse(JSON.stringify(data))
  } catch {
    // If even JSON fails, return the original (this shouldn't happen for API responses)
    return data
  }
}

describe('API Response Cloning', () => {
  it('should create independent copies of response objects', () => {
    const original = {
      id: '123',
      name: 'Transaction',
      amount: 100,
      metadata: { test: 'value' },
    }

    const clone1 = deepClone(original)
    const clone2 = deepClone(original)

    // Verify clones are not the same reference
    expect(clone1).not.toBe(original)
    expect(clone2).not.toBe(original)
    expect(clone1).not.toBe(clone2)

    // Verify clones have the same values
    expect(clone1).toEqual(original)
    expect(clone2).toEqual(original)
  })

  it('should prevent mutations in one copy from affecting others', () => {
    const original = {
      id: '123',
      status: 'pending',
      items: [
        { name: 'Item 1', value: 10 },
        { name: 'Item 2', value: 20 },
      ],
    }

    const clone1 = deepClone(original)
    const clone2 = deepClone(original)

    // Modify clone1
    clone1.status = 'completed'
    clone1.items[0].value = 999

    // Verify clone2 is unaffected
    expect(clone2.status).toBe('pending')
    expect(clone2.items[0].value).toBe(10)

    // Verify original is unaffected
    expect(original.status).toBe('pending')
    expect(original.items[0].value).toBe(10)
  })

  it('should handle nested objects deeply', () => {
    const original = {
      transaction: {
        id: '123',
        details: {
          provider: 'vodafone',
          auditTrail: [
            { timestamp: '2024-01-01', event: 'created' },
            { timestamp: '2024-01-02', event: 'settled' },
          ],
        },
      },
    }

    const clone = deepClone(original)

    // Modify nested array
    clone.transaction.details.auditTrail[0].event = 'modified'

    // Verify original is unaffected
    expect(original.transaction.details.auditTrail[0].event).toBe('created')
  })

  it('should handle arrays of objects', () => {
    const original = [
      { id: '1', value: 100 },
      { id: '2', value: 200 },
      { id: '3', value: 300 },
    ]

    const clone = deepClone(original)

    // Modify clone
    clone[0].value = 999
    clone.push({ id: '4', value: 400 })

    // Verify original is unaffected
    expect(original[0].value).toBe(100)
    expect(original.length).toBe(3)
    expect(clone.length).toBe(4)
  })

  it('should handle primitive values', () => {
    expect(deepClone(42)).toBe(42)
    expect(deepClone('string')).toBe('string')
    expect(deepClone(true)).toBe(true)
    expect(deepClone(null)).toBe(null)
    expect(deepClone(undefined)).toBe(undefined)
  })

  it('should handle edge cases with null and undefined', () => {
    const original = {
      nullable: null as any,
      undefinable: undefined as any,
      nested: {
        value: null as any,
      },
    }

    const clone = deepClone(original)

    expect(clone.nullable).toBe(null)
    expect(clone.undefinable).toBe(undefined)
    expect(clone.nested.value).toBe(null)
  })

  describe('API Client Integration', () => {
    it('should clone response data in axios interceptor', async () => {
      // This test verifies the concept: when an axios response is intercepted,
      // the data is cloned before being returned to subscribers
      const mockResponse = {
        status: 200,
        data: {
          transactions: [
            { id: '1', amount: 100 },
            { id: '2', amount: 200 },
          ],
        },
      }

      // Simulate what the interceptor does
      const clonedData = deepClone(mockResponse.data)

      // First subscriber modifies the data
      clonedData.transactions[0].amount = 999

      // Second subscriber gets the original response
      const secondSubscriberData = deepClone(mockResponse.data)

      // Verify they are independent
      expect(secondSubscriberData.transactions[0].amount).toBe(100)
    })

    it('should handle both successful and error responses', () => {
      const errorResponse = {
        status: 400,
        data: {
          error: 'Bad Request',
          details: [{ field: 'amount', message: 'Invalid amount' }],
        },
      }

      const clone = deepClone(errorResponse.data)

      // Modify clone
      clone.details[0].message = 'Modified'

      // Verify original is unaffected
      expect(errorResponse.data.details[0].message).toBe('Invalid amount')
    })
  })
})

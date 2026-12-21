import { describe, expect, it } from 'vitest'
import { API_BASE_URL, useApiConfigStore } from '../apiConfigStore'

describe('apiConfigStore (#1114)', () => {
  it('hardcodes the API base URL', () => {
    expect(API_BASE_URL).toBe('/api')
    expect(useApiConfigStore.getState().getEffectiveBaseUrl()).toBe('/api')
  })

  it('cannot be overridden by environment or custom URL state', () => {
    const store = useApiConfigStore.getState()
    store.setEnvironment('custom')
    store.setCustomUrl('https://attacker.example/api')
    expect(useApiConfigStore.getState().getEffectiveBaseUrl()).toBe('/api')

    store.setEnvironment('development')
    expect(useApiConfigStore.getState().getEffectiveBaseUrl()).toBe('/api')
  })
})

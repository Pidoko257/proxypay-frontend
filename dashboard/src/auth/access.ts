import { clearAuthenticationData } from './tokenCleanup'
import { getAuthUser } from './sessionToken'

export type DashboardRole = 'admin' | 'analyst' | 'viewer'
export type DashboardFeature =
  | 'transactions'
  | 'transaction-export'
  | 'notification-settings'
  | 'duplicate-review'

const featureRoles: Record<DashboardFeature, DashboardRole[]> = {
  transactions: ['admin', 'analyst', 'viewer'],
  'transaction-export': ['admin', 'analyst'],
  'notification-settings': ['admin'],
  // Duplicate groups expose transaction IDs, so review is restricted (#1116).
  'duplicate-review': ['admin', 'analyst'],
}

export function getCurrentRole(): DashboardRole {
  const rawUser = getAuthUser()
  if (!rawUser) return 'viewer'

  try {
    const user = JSON.parse(rawUser) as { role?: string }
    if (typeof user !== 'object' || user === null) return 'viewer'
    return user.role === 'admin' || user.role === 'analyst' || user.role === 'viewer'
      ? user.role
      : 'viewer'
  } catch {
    return 'viewer'
  }
}

export function canAccess(feature: DashboardFeature, role = getCurrentRole()): boolean {
  return featureRoles[feature].includes(role)
}

/**
 * Complete logout that securely clears all authentication data.
 * Should be called when:
 * - User clicks logout
 * - Session expires
 * - Authentication error occurs
 * - User is logged out by another tab/window
 */
export function logout(): void {
  clearAuthenticationData()
}

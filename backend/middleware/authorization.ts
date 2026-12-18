/**
 * Authorization Middleware
 * Validates user permissions for resource access, especially for user-specific data like reports.
 */

import { Request, Response, NextFunction } from 'express'

/**
 * Extended Express Request with authenticated user information
 */
export interface AuthenticatedRequest extends Request {
  user?: {
    id: string
    email: string
    role: 'admin' | 'analyst' | 'viewer'
  }
}

/**
 * Middleware to validate that users can only access their own data.
 * Compares the authenticated user ID with the requested resource's user ID.
 * Admins bypass this check and can access any user's data.
 *
 * Usage:
 * ```
 * app.get('/reports/:userId', authenticate, authorizeUserAccess, handler)
 * ```
 *
 * @example
 * ```
 * router.get(
 *   '/reports/:userId',
 *   authenticate,
 *   authorizeUserAccess,
 *   (req, res) => {
 *     // Handler - user is authorized
 *   }
 * )
 * ```
 */
export function authorizeUserAccess(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  // Get the user ID from request path params
  const { userId } = req.params
  const authenticatedUserId = req.user?.id
  const userRole = req.user?.role

  // Check if user is authenticated
  if (!authenticatedUserId) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Authentication required',
    })
    return
  }

  // Validate user ID format
  if (!validateUserId(userId)) {
    res.status(400).json({
      error: 'Bad Request',
      message: 'Invalid user ID format',
    })
    return
  }

  // Check if user is trying to access their own data or is an admin
  const isOwnData = authenticatedUserId === userId
  const isAdmin = userRole === 'admin'

  if (!isOwnData && !isAdmin) {
    // Log potential unauthorized access attempt
    console.warn(`Unauthorized access attempt: user ${authenticatedUserId} tried to access data for user ${userId}`)

    res.status(403).json({
      error: 'Forbidden',
      message: 'You can only access your own data',
    })
    return
  }

  // User is authorized, proceed to next middleware/handler
  next()
}

/**
 * Middleware to verify user can perform administrative actions.
 * Only admin users can proceed.
 *
 * @example
 * ```
 * router.post('/users/:userId/disable', authenticate, requireAdmin, handler)
 * ```
 */
export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Authentication required',
    })
    return
  }

  if (req.user.role !== 'admin') {
    console.warn(`Admin-only action attempted by user ${req.user.id} with role ${req.user.role}`)

    res.status(403).json({
      error: 'Forbidden',
      message: 'Admin access required',
    })
    return
  }

  next()
}

/**
 * Middleware to verify user has at least analyst role.
 */
export function requireAnalyst(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Authentication required',
    })
    return
  }

  const roleHierarchy: Record<string, number> = {
    viewer: 0,
    analyst: 1,
    admin: 2,
  }

  const userLevel = roleHierarchy[req.user.role] || 0
  const requiredLevel = roleHierarchy['analyst']

  if (userLevel < requiredLevel) {
    console.warn(`Analyst-level action attempted by user ${req.user.id} with role ${req.user.role}`)

    res.status(403).json({
      error: 'Forbidden',
      message: 'Analyst or higher access required',
    })
    return
  }

  next()
}

/**
 * Validate user ID format and type.
 * Accepts:
 * - Alphanumeric characters (a-z, A-Z, 0-9)
 * - Hyphens (-) and underscores (_)
 * - Dots (.) and @ symbols (for email-like IDs)
 *
 * Rejects:
 * - Special characters that could be used for injection attacks
 * - Empty strings or strings longer than 255 characters
 *
 * @param {unknown} userId - The user ID to validate
 * @returns {boolean} True if the user ID format is valid
 */
export function validateUserId(userId: unknown): boolean {
  if (typeof userId !== 'string') {
    return false
  }

  if (userId.length === 0 || userId.length > 255) {
    return false
  }

  // Allow alphanumeric, hyphens, underscores, dots, and @ symbols
  // This pattern matches typical user ID formats like:
  // - user-123
  // - user_456
  // - user.email@domain.com
  // - 550e8400e29b41d4a716446655440000 (UUID-like)
  return /^[a-zA-Z0-9._\-@]+$/.test(userId)
}

/**
 * Sanitize user ID to prevent potential injection attacks.
 * Strips leading/trailing whitespace and validates format.
 *
 * @param {string} userId - The user ID to sanitize
 * @returns {string | null} The sanitized user ID, or null if invalid
 */
export function sanitizeUserId(userId: string): string | null {
  const trimmed = userId.trim()

  if (!validateUserId(trimmed)) {
    return null
  }

  return trimmed
}

/**
 * Create an audit log entry for data access.
 * This should be called in route handlers to track who accessed what data.
 *
 * @param {string} authenticatedUserId - The user making the request
 * @param {string} targetUserId - The user whose data is being accessed
 * @param {string} action - The action being performed (view, export, download)
 * @param {boolean} success - Whether the action was successful
 * @param {Record<string, unknown>} metadata - Additional context
 */
export async function logDataAccess(
  authenticatedUserId: string,
  targetUserId: string,
  action: 'view' | 'export' | 'download' | 'delete' | 'update',
  success: boolean,
  metadata?: Record<string, unknown>
): Promise<void> {
  // Log to console (in production, this would be a database call)
  const isOwnData = authenticatedUserId === targetUserId

  console.log(`[AUDIT] User ${authenticatedUserId} ${action} ${isOwnData ? 'their own' : `user ${targetUserId}'s`} data - ${success ? 'SUCCESS' : 'FAILED'}`, {
    timestamp: new Date().toISOString(),
    authenticatedUserId,
    targetUserId,
    action,
    success,
    metadata,
  })

  // In production, persist to database:
  // await db.query(
  //   `INSERT INTO audit_logs (user_id, target_user_id, action, success, metadata, timestamp)
  //    VALUES ($1, $2, $3, $4, $5, NOW())`,
  //   [authenticatedUserId, targetUserId, action, success, JSON.stringify(metadata)]
  // )
}

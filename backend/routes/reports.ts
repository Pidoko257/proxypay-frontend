/**
 * Report Routes
 * Handles generating, retrieving, and exporting reports with proper authorization checks.
 * All endpoints require the user to be authenticated and authorized.
 */

import express, { Request, Response } from 'express'
import {
  AuthenticatedRequest,
  authorizeUserAccess,
  validateUserId,
  logDataAccess,
  requireAnalyst,
} from '../middleware/authorization'

const router = express.Router()

/**
 * GET /api/reports/:userId
 * Retrieve report data for a specific user
 *
 * Query parameters:
 * - dateFrom: Start date for report (ISO 8601)
 * - dateTo: End date for report (ISO 8601)
 * - format: Response format (json, csv) - default: json
 *
 * Response: 200 OK with report data
 * Errors:
 * - 400: Invalid user ID format
 * - 401: Not authenticated
 * - 403: Not authorized to access this user's data
 * - 404: Report not found
 * - 500: Server error
 *
 * @example
 * GET /api/reports/user-123?dateFrom=2024-01-01&dateTo=2024-01-31&format=json
 */
router.get(
  '/:userId',
  authorizeUserAccess, // Verify authentication and authorization
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { userId } = req.params
      const { dateFrom, dateTo, format = 'json' } = req.query

      // Validate user ID format (additional safety check)
      if (!validateUserId(userId)) {
        res.status(400).json({
          error: 'Invalid user ID format',
        })
        return
      }

      // Validate date parameters if provided
      if (dateFrom && typeof dateFrom === 'string') {
        try {
          new Date(dateFrom).toISOString()
        } catch {
          res.status(400).json({
            error: 'Invalid dateFrom format. Use ISO 8601 format (YYYY-MM-DD)',
          })
          return
        }
      }

      if (dateTo && typeof dateTo === 'string') {
        try {
          new Date(dateTo).toISOString()
        } catch {
          res.status(400).json({
            error: 'Invalid dateTo format. Use ISO 8601 format (YYYY-MM-DD)',
          })
          return
        }
      }

      // Log the access attempt
      const authenticatedUserId = req.user!.id

      try {
        // Fetch report from database
        // In production, replace with actual database query
        const report = await generateReportForUser(userId, dateFrom as string | undefined, dateTo as string | undefined)

        // Log successful access
        await logDataAccess(authenticatedUserId, userId, 'view', true, {
          format,
          dateRange: { from: dateFrom, to: dateTo },
        })

        // Return report based on requested format
        if (format === 'csv') {
          res.header('Content-Type', 'text/csv')
          res.send(convertReportToCsv(report))
        } else {
          res.json(report)
        }
      } catch (error) {
        // Log failed access
        await logDataAccess(authenticatedUserId, userId, 'view', false, {
          error: error instanceof Error ? error.message : 'Unknown error',
        })

        if (error instanceof Error && error.message.includes('not found')) {
          res.status(404).json({
            error: 'Report not found',
          })
        } else {
          throw error
        }
      }
    } catch (error) {
      console.error('Error retrieving report:', error)
      res.status(500).json({
        error: 'Failed to retrieve report',
        message: process.env.NODE_ENV === 'development' ? (error as Error).message : undefined,
      })
    }
  }
)

/**
 * POST /api/reports/:userId/export
 * Export a report for a specific user
 *
 * Request body:
 * {
 *   format: 'csv' | 'json' | 'pdf' - Export format
 *   dateFrom?: string - Start date (ISO 8601)
 *   dateTo?: string - End date (ISO 8601)
 *   includeMetadata?: boolean - Include metadata section
 * }
 *
 * Response: 200 OK with exported report (file download)
 * Errors:
 * - 400: Invalid parameters
 * - 401: Not authenticated
 * - 403: Not authorized
 * - 500: Server error
 */
router.post(
  '/:userId/export',
  requireAnalyst, // Requires analyst role or higher
  authorizeUserAccess,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { userId } = req.params
      const { format = 'csv', dateFrom, dateTo, includeMetadata = true } = req.body
      const authenticatedUserId = req.user!.id

      // Validate user ID
      if (!validateUserId(userId)) {
        res.status(400).json({
          error: 'Invalid user ID format',
        })
        return
      }

      // Validate format
      if (!['csv', 'json', 'pdf'].includes(format)) {
        res.status(400).json({
          error: 'Invalid export format. Allowed: csv, json, pdf',
        })
        return
      }

      try {
        // Generate report
        const report = await generateReportForUser(userId, dateFrom, dateTo)

        // Convert to requested format
        let content: string | Buffer
        let mimeType: string
        const fileName = `report-${userId}-${new Date().toISOString().split('T')[0]}`

        switch (format) {
          case 'csv':
            content = convertReportToCsv(report, includeMetadata)
            mimeType = 'text/csv;charset=utf-8'
            break
          case 'json':
            content = JSON.stringify(
              {
                ...report,
                metadata: {
                  ...report.metadata,
                  exportedBy: authenticatedUserId,
                  exportedAt: new Date().toISOString(),
                },
              },
              null,
              2
            )
            mimeType = 'application/json'
            break
          case 'pdf':
            content = await convertReportToPdf(report)
            mimeType = 'application/pdf'
            break
          default:
            throw new Error(`Unsupported format: ${format}`)
        }

        // Log the export
        await logDataAccess(authenticatedUserId, userId, 'export', true, {
          format,
          fileSize: typeof content === 'string' ? content.length : content.length,
        })

        // Send response
        res.header('Content-Type', mimeType)
        res.header('Content-Disposition', `attachment; filename="${fileName}.${format}"`)
        res.send(content)
      } catch (error) {
        // Log failed export
        await logDataAccess(authenticatedUserId, userId, 'export', false, {
          error: error instanceof Error ? error.message : 'Unknown error',
        })

        throw error
      }
    } catch (error) {
      console.error('Error exporting report:', error)
      res.status(500).json({
        error: 'Failed to export report',
        message: process.env.NODE_ENV === 'development' ? (error as Error).message : undefined,
      })
    }
  }
)

/**
 * DELETE /api/reports/:userId/:reportId
 * Delete a specific report (only owners and admins)
 */
router.delete(
  '/:userId/:reportId',
  authorizeUserAccess,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { userId, reportId } = req.params
      const authenticatedUserId = req.user!.id

      // Validate parameters
      if (!validateUserId(userId) || !validateUserId(reportId)) {
        res.status(400).json({
          error: 'Invalid user ID or report ID format',
        })
        return
      }

      try {
        // Delete report from database
        await deleteReportForUser(userId, reportId)

        // Log the deletion
        await logDataAccess(authenticatedUserId, userId, 'delete', true, {
          reportId,
        })

        res.json({
          message: 'Report deleted successfully',
        })
      } catch (error) {
        // Log failed deletion
        await logDataAccess(authenticatedUserId, userId, 'delete', false, {
          reportId,
          error: error instanceof Error ? error.message : 'Unknown error',
        })

        throw error
      }
    } catch (error) {
      console.error('Error deleting report:', error)
      res.status(500).json({
        error: 'Failed to delete report',
        message: process.env.NODE_ENV === 'development' ? (error as Error).message : undefined,
      })
    }
  }
)

// ─── Helper Functions ────────────────────────────────────────────────────────

/**
 * Generate report data for a specific user
 * In production, this would query the database with proper filtering
 */
async function generateReportForUser(
  userId: string,
  dateFrom?: string,
  dateTo?: string
): Promise<Record<string, unknown>> {
  // Simulate database query that filters by user ID
  // Real implementation would use parameterized queries:
  // SELECT * FROM reports WHERE user_id = $1 AND date >= $2 AND date <= $3

  return {
    metadata: {
      userId,
      generatedAt: new Date().toISOString(),
      dateRange: {
        from: dateFrom || '2024-01-01',
        to: dateTo || new Date().toISOString().split('T')[0],
      },
    },
    summary: {
      totalTransactions: 1234,
      totalAmount: 50000.0,
      averageTransaction: 40.52,
    },
    transactions: [],
  }
}

/**
 * Convert report to CSV format
 */
function convertReportToCsv(report: Record<string, unknown>, includeMetadata = true): string {
  const lines: string[] = []

  if (includeMetadata) {
    lines.push('REPORT METADATA')
    lines.push(`Generated: ${report.metadata}`)
    lines.push('')
  }

  lines.push('SUMMARY')
  lines.push('Total Transactions,Total Amount,Average Transaction')
  const summary = report.summary as Record<string, unknown>
  lines.push(`${summary.totalTransactions},${summary.totalAmount},${summary.averageTransaction}`)

  return lines.join('\n')
}

/**
 * Convert report to PDF format (placeholder)
 * In production, use a library like PDFKit or similar
 */
async function convertReportToPdf(report: Record<string, unknown>): Promise<Buffer> {
  // Placeholder - in production use actual PDF generation library
  const content = JSON.stringify(report, null, 2)
  return Buffer.from(`%PDF-1.4\n${content}`)
}

/**
 * Delete a specific report for a user
 */
async function deleteReportForUser(userId: string, reportId: string): Promise<void> {
  // In production: DELETE FROM reports WHERE user_id = $1 AND id = $2
  console.log(`Deleting report ${reportId} for user ${userId}`)
}

export default router

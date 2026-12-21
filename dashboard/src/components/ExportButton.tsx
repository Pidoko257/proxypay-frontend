import React, { useEffect, useState } from 'react'
import { AlertCircle, CalendarClock, Download, FileText, Loader, X } from 'lucide-react'
import { useTransactionStore } from '../stores/transactionStore'
import { proxyPayAPI } from '../services/api'
import { CSVExporter } from '../services/csv'
import type { ChunkedExportProgress } from '../services/csv'
import { checkpointManager } from '../services/exportCheckpoint'
import {
  printTransactionReportAsync,
  cancelReportGeneration
} from '../services/print'
import '../styles/ExportButton.css'
import { canAccess } from '../auth/access'
import { ExportScheduleDialog } from './ExportScheduleDialog'
import { logger } from '../utils/logger'

export const ExportButton: React.FC = () => {
  const { transactions, filters } = useTransactionStore()
  const [exporting, setExporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [includeAudit, setIncludeAudit] = useState(false)
  const [showOptions, setShowOptions] = useState(false)
  const [scheduledFor, setScheduledFor] = useState('')
  const [scheduling, setScheduling] = useState(false)
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false)
  const [reportGenerating, setReportGenerating] = useState(false)
  const [reportProgress, setReportProgress] = useState(0)
  const [exportAnnouncement, setExportAnnouncement] = useState('')
  const [lastCheckpointId, setLastCheckpointId] = useState<string | null>(null)
  const [canResume, setCanResume] = useState(false)

  // Check for resumable exports on component mount
  useEffect(() => {
    const checkForCheckpoints = async () => {
      try {
        const checkpoints = await checkpointManager.getAllCheckpoints()
        const inProgressCheckpoint = checkpoints.find(
          (cp) => cp.status === 'in_progress'
        )
        if (inProgressCheckpoint) {
          setLastCheckpointId(inProgressCheckpoint.id)
          setCanResume(true)
        }
      } catch (error) {
        logger.error('Failed to check for checkpoints:', error)
      }
    }

    checkForCheckpoints()

    // Periodically check for expired checkpoints
    const interval = setInterval(() => {
      checkpointManager.clearExpiredCheckpoints().catch((error) =>
        logger.error('Failed to clear expired checkpoints:', error)
      )
    }, 1000 * 60 * 5) // Every 5 minutes

    return () => clearInterval(interval)
  }, [])

  if (!canAccess('transaction-export')) {
    return null
  }

  const handleExport = async () => {
    if (transactions.length === 0) {
      alert('No transactions to export')
      return
    }

    setExporting(true)
    setProgress(0)
    setExportAnnouncement('Preparing transaction export.')

    try {
      const { csv, checkpointId } = await CSVExporter.generateCSVChunked(
        transactions,
        includeAudit,
        (chunkProgress: ChunkedExportProgress) => {
          const percentComplete = Math.round(chunkProgress.percentComplete)
          setProgress(percentComplete)
          setExportAnnouncement(
            `Exporting ${chunkProgress.totalCount} transactions: ${percentComplete}% complete.`
          )
        }
      )

      const filename = CSVExporter.generateFilename('transactions')
      CSVExporter.downloadCSV(csv, filename)

      setProgress(100)
      setExportAnnouncement(
        `Export complete: ${transactions.length} transactions downloaded.`
      )
      setShowOptions(false)
      alert(`Exported ${transactions.length} transaction${transactions.length !== 1 ? 's' : ''} successfully`)

      // Clear the checkpoint after successful export
      if (checkpointId) {
        await checkpointManager
          .deleteCheckpoint(checkpointId)
          .catch((error) =>
            logger.error('Failed to clear export checkpoint:', error)
          )
      }

      setTimeout(() => {
        setExporting(false)
        setProgress(0)
        setCanResume(false)
        setLastCheckpointId(null)
      }, 1500)
    } catch (error) {
      logger.error('Export failed:', error)
      alert('Failed to export transactions. You can resume the export if you try again.')
      setExporting(false)
      setProgress(0)
    }
  }

  const handleResumeExport = async () => {
    if (!lastCheckpointId) {
      alert('No export to resume')
      return
    }

    setExporting(true)
    setProgress(0)
    setExportAnnouncement('Resuming transaction export from checkpoint.')

    try {
      const result = await CSVExporter.resumeExportFromCheckpoint(
        lastCheckpointId,
        transactions,
        (chunkProgress: ChunkedExportProgress) => {
          const percentComplete = Math.round(chunkProgress.percentComplete)
          setProgress(percentComplete)
          setExportAnnouncement(
            `Resuming export: ${percentComplete}% complete (${chunkProgress.processedCount}/${chunkProgress.totalCount})`
          )
        }
      )

      if (!result) {
        alert('Checkpoint expired. Please start a new export.')
        setCanResume(false)
        setLastCheckpointId(null)
        setExporting(false)
        return
      }

      const { csv, checkpointId } = result
      const filename = CSVExporter.generateFilename('transactions')
      CSVExporter.downloadCSV(csv, filename)

      setProgress(100)
      setExportAnnouncement(
        `Export complete: ${transactions.length} transactions downloaded.`
      )
      setShowOptions(false)
      alert(
        `Export resumed and completed: ${transactions.length} transaction${transactions.length !== 1 ? 's' : ''}`
      )

      // Clear the checkpoint after successful export
      await checkpointManager
        .deleteCheckpoint(checkpointId)
        .catch((error) =>
          logger.error('Failed to clear export checkpoint:', error)
        )

      setTimeout(() => {
        setExporting(false)
        setProgress(0)
        setCanResume(false)
        setLastCheckpointId(null)
      }, 1500)
    } catch (error) {
      logger.error('Resume export failed:', error)
      alert('Failed to resume export. Please try again or start a new export.')
      setExporting(false)
      setProgress(0)
    }
  }

  const handleReport = async () => {
    if (transactions.length === 0) {
      alert('No transactions available for a report')
      return
    }

    setReportGenerating(true)
    setReportProgress(0)
    setExportAnnouncement('Generating transaction report...')

    try {
      await printTransactionReportAsync(
        transactions,
        (progress) => {
          setReportProgress(progress)
          setExportAnnouncement(`Generating report: ${Math.round(progress)}% complete`)
        },
        30000 // 30 second timeout
      )
      setReportProgress(100)
      setExportAnnouncement('Report generated successfully')
      setShowOptions(false)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setExportAnnouncement('Report generation cancelled')
      } else {
        console.error('Report generation failed:', error)
        setExportAnnouncement(`Report generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
        alert('Failed to generate report. Please try again.')
      }
    } finally {
      setReportGenerating(false)
      setTimeout(() => {
        setReportProgress(0)
        setExportAnnouncement('')
      }, 2000)
    }
  }

  const handleCancelReport = () => {
    cancelReportGeneration()
    setReportGenerating(false)
    setReportProgress(0)
    setExportAnnouncement('Report generation cancelled')
  }

  const handleSchedule = async () => {
    if (!scheduledFor) {
      alert('Choose when the export should be ready')
      return
    }

    setScheduling(true)
    const payload = {
      includeAuditTrail: includeAudit,
      scheduledFor: new Date(scheduledFor).toISOString(),
      filters: useTransactionStore.getState().filters,
    }
    const maxAttempts = 3
    try {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          await proxyPayAPI.scheduleExport(payload)
          break
        } catch (err) {
          if (attempt === maxAttempts) throw err
          await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** (attempt - 1)))
        }
      }
      alert('Export scheduled. You will be notified when it is ready.')
      setScheduledFor('')
      setShowOptions(false)
    } catch (error) {
      logger.error('Scheduling export failed after retries:', error)
      alert('Failed to schedule export after retrying. Please check your connection and try again.')
    } finally {
      setScheduling(false)
    }
  }

  return (
    <>
      <div className="export-container">
        <button
          className={`export-button ${exporting ? 'loading' : ''}`}
          onClick={() => (exporting ? null : setShowOptions(!showOptions))}
          disabled={exporting || reportGenerating}
          aria-haspopup="true"
          aria-expanded={showOptions}
        >
          {exporting ? (
            <>
              <Loader size={18} className="spinner" />
              {progress > 0 ? `${Math.round(progress)}%` : 'Preparing...'}
            </>
          ) : (
            <>
              <Download size={18} />
              Export CSV
            </>
          )}
        </button>

        {exporting && progress > 0 && (
          <div
            className="progress-bar"
            role="progressbar"
            aria-label="CSV export progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
          >
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
        )}

        {reportGenerating && (
          <div className="report-generation-modal">
            <div className="report-generation-dialog">
              <div className="report-header">
                <h3>Generating Transaction Report</h3>
                <button
                  className="close-button"
                  onClick={handleCancelReport}
                  aria-label="Cancel report generation"
                  title="Cancel"
                >
                  <X size={20} />
                </button>
              </div>
              <div
                className="progress-bar"
                role="progressbar"
                aria-label="Report generation progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(reportProgress)}
              >
                <div className="progress-fill" style={{ width: `${reportProgress}%` }} />
              </div>
              <p className="progress-text">
                {Math.round(reportProgress)}% complete
              </p>
              <button
                className="cancel-button"
                onClick={handleCancelReport}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {exportAnnouncement}
        </div>

        {canResume && !exporting && !reportGenerating && (
          <div className="export-recovery-banner" role="status" aria-live="polite">
            <AlertCircle size={18} />
            <span>
              You have an incomplete export from a previous attempt. Would you like to resume it?
            </span>
            <button
              className="action-button secondary"
              onClick={handleResumeExport}
              type="button"
            >
              Resume Export
            </button>
          </div>
        )}

        {showOptions && !exporting && !reportGenerating && (
          <div className="export-options" role="group" aria-label="Export options">
            <label className="option-item">
              <input
                type="checkbox"
                checked={includeAudit}
                onChange={(e) => setIncludeAudit(e.target.checked)}
              />
              <span>Include Audit Trail</span>
            </label>

            <div className="option-info">
              <p>
                <strong>{transactions.length}</strong> transaction
                {transactions.length !== 1 ? 's' : ''} will be exported
              </p>
              {transactions.length > 10000 && (
                <p className="warning">
                  Progress will be shown for large exports
                </p>
              )}
            </div>

            <button className="action-button primary" onClick={handleExport} disabled={exporting}>
              Download CSV
            </button>

            <button className="action-button report" onClick={handleReport} disabled={reportGenerating}>
              <FileText size={16} />
              Print / Save PDF Report
            </button>

            <label className="schedule-field">
              <span>Notify me when ready</span>
              <input
                type="datetime-local"
                value={scheduledFor}
                min={new Date().toISOString().slice(0, 16)}
                onChange={(event) => setScheduledFor(event.target.value)}
                disabled={scheduling}
              />
            </label>
            <button
              className="action-button schedule"
              onClick={handleSchedule}
              disabled={scheduling || !scheduledFor}
            >
              <CalendarClock size={16} />
              {scheduling ? 'Scheduling...' : 'Schedule Export'}
            </button>

            <button
              className="action-button secondary"
              onClick={() => setShowOptions(false)}
            >
              Cancel
            </button>

            {canAccess('transaction-export') && (
              <button
                className="action-button secondary"
                onClick={() => {
                  setShowOptions(false)
                  setScheduleDialogOpen(true)
                }}
              >
                <CalendarClock size={16} />
                Manage scheduled exports
              </button>
            )}
          </div>
        )}
      </div>

      {canAccess('transaction-export') && (
        <ExportScheduleDialog
          isOpen={scheduleDialogOpen}
          onClose={() => setScheduleDialogOpen(false)}
          filters={filters}
          includeAuditTrail={includeAudit}
        />
      )}
    </>
  )
}

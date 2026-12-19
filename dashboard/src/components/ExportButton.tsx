import React, { useState, useEffect } from 'react'
import { CalendarClock, Download, Loader, AlertCircle, FileText } from 'lucide-react'
import { useTransactionStore } from '../stores/transactionStore'
import { useExportScheduleStore } from '../stores/exportScheduleStore'
import { useToastStore } from '../stores/toastStore'
import { proxyPayAPI } from '../services/api'
import { CSVExporter, ChunkedExportProgress } from '../services/csv'
import { printTransactionReport } from '../services/print'
import { validateExternalUrl } from '../services/security'
import { checkpointManager } from '../services/exportCheckpoint'
import '../styles/ExportButton.css'
import { canAccess } from '../auth/access'
import { ExportScheduleDialog } from './ExportScheduleDialog'

type AccountingPlatform = 'generic' | 'quickbooks' | 'xero'

export const ExportButton: React.FC = () => {
  const { transactions, filters } = useTransactionStore()
  const setCompletionNotification = useExportScheduleStore(
    (state) => state.setCompletionNotification
  )
  const { success: toastSuccess, error: toastError, warning: toastWarning } = useToastStore()
  const [exporting, setExporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [includeAudit, setIncludeAudit] = useState(false)
  const [platform, setPlatform] = useState<AccountingPlatform>('generic')
  const [showOptions, setShowOptions] = useState(false)
  const [scheduledFor, setScheduledFor] = useState('')
  const [scheduling, setScheduling] = useState(false)
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false)
  const [lastCheckpointId, setLastCheckpointId] = useState<string | null>(null)
  const [canResume, setCanResume] = useState(false)
  const [exportAnnouncement, setExportAnnouncement] = useState('')
  const [completionMessage, setCompletionMessage] = useState('')
  const [completionUrl, setCompletionUrl] = useState('')
  const [completionUrlWarning, setCompletionUrlWarning] = useState(false)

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
        console.error('Failed to check for checkpoints:', error)
      }
    }

    checkForCheckpoints()

    // Periodically check for expired checkpoints
    const interval = setInterval(() => {
      checkpointManager.clearExpiredCheckpoints().catch(console.error)
    }, 1000 * 60 * 5) // Every 5 minutes

    return () => clearInterval(interval)
  }, [])

  if (!canAccess('transaction-export')) {
    return null
  }

  const handleExport = async () => {
    if (transactions.length === 0) {
      toastWarning('No transactions to export')
      return
    }

    setExporting(true)
    setProgress(0)
    setExportAnnouncement('Preparing transaction export.')

    try {
      const { csv, checkpointId } = await CSVExporter.generateCSVChunked(
        transactions,
        includeAudit,
        (progress: ChunkedExportProgress) => {
          const percentComplete = Math.round(progress.percentComplete)
          setProgress(percentComplete)
          setExportAnnouncement(
            `Exporting ${progress.totalCount} transactions: ${percentComplete}% complete.`
          )
        }
      )

      const filename = CSVExporter.generateFilename('transactions')
      CSVExporter.downloadCSV(csv, filename)

      setProgress(100)
      setExportAnnouncement(`Export complete: ${transactions.length} transactions downloaded.`)
      setShowOptions(false)
      toastSuccess(
        `Exported ${transactions.length} transaction${transactions.length !== 1 ? 's' : ''} successfully`
      )

      // Clear the checkpoint after successful export
      await checkpointManager.deleteCheckpoint(checkpointId)

      setTimeout(() => {
        setExporting(false)
        setProgress(0)
        setCanResume(false)
        setLastCheckpointId(null)
      }, 1500)
    } catch (error) {
      console.error('Export failed:', error)
      toastError('Failed to export transactions. You can resume the export if you try again.')
      setExporting(false)
      setProgress(0)
    }
  }

  const handleResumeExport = async () => {
    if (!lastCheckpointId) {
      toastError('No export to resume')
      return
    }

    setExporting(true)
    setProgress(0)
    setExportAnnouncement('Resuming transaction export from checkpoint.')

    try {
      const result = await CSVExporter.resumeExportFromCheckpoint(
        lastCheckpointId,
        transactions,
        (progress: ChunkedExportProgress) => {
          const percentComplete = Math.round(progress.percentComplete)
          setProgress(percentComplete)
          setExportAnnouncement(
            `Resuming export: ${percentComplete}% complete (${progress.processedCount}/${progress.totalCount})`
          )
        }
      )

      if (!result) {
        toastError('Checkpoint expired. Please start a new export.')
        setCanResume(false)
        setLastCheckpointId(null)
        setExporting(false)
        return
      }

      const { csv, checkpointId } = result
      const filename = CSVExporter.generateFilename('transactions')
      CSVExporter.downloadCSV(csv, filename)

      setProgress(100)
      setExportAnnouncement(`Export complete: ${transactions.length} transactions downloaded.`)
      setShowOptions(false)
      toastSuccess(
        `Export resumed and completed: ${transactions.length} transaction${transactions.length !== 1 ? 's' : ''}`
      )

      // Clear the checkpoint after successful export
      await checkpointManager.deleteCheckpoint(checkpointId)

      setTimeout(() => {
        setExporting(false)
        setProgress(0)
        setCanResume(false)
        setLastCheckpointId(null)
      }, 1500)
    } catch (error) {
      console.error('Resume export failed:', error)
      toastError('Failed to resume export. Please try again or start a new export.')
      setExporting(false)
      setProgress(0)
    }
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
      console.error('Scheduling export failed after retries:', error)
      alert('Failed to schedule export after retrying. Please check your connection and try again.')
    } finally {
      setScheduling(false)
    }
  }

  const handleReport = async () => {
    try {
      await printTransactionReport(transactions, includeAudit)
    } catch (error) {
      console.error('Failed to generate report:', error)
      toastError('Failed to generate PDF report')
    }
  }

  return (
    <>
      <div className="export-container">
        {completionMessage && (
          <div className="export-completion-notice" role="status">
            <span>{completionMessage}</span>
            {completionUrlWarning && (
              <span role="alert">The notification link was blocked because it is not a safe HTTPS URL.</span>
            )}
            {completionUrl && (
              <button
                type="button"
                onClick={() => {
                  const trustedDomains = (import.meta.env.VITE_TRUSTED_REDIRECT_DOMAINS || '')
                    .split(',')
                    .map((domain: string) => domain.trim())
                    .filter(Boolean)
                  const validatedUrl = validateExternalUrl(
                    completionUrl,
                    window.location.origin,
                    trustedDomains
                  )
                  if (!validatedUrl) return
                  const isExternal = validatedUrl.url.origin !== window.location.origin
                  if (
                    isExternal &&
                    !window.confirm(
                      validatedUrl.trusted
                        ? `Open the trusted external destination ${validatedUrl.url.host}?`
                        : `This destination is not in the trusted allowlist (${validatedUrl.url.host}). Continue?`
                    )
                  ) return
                  console.info('[security-audit] External redirect approved', {
                    host: validatedUrl.url.host,
                    timestamp: new Date().toISOString(),
                  })
                  window.open(validatedUrl.url.href, '_blank', 'noopener,noreferrer')
                }}
              >
                Open export link
              </button>
            )}
          </div>
        )}

        <button
          className={`export-button ${exporting ? 'loading' : ''}`}
          onClick={() => (exporting ? null : setShowOptions(!showOptions))}
          disabled={exporting}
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

        <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {exportAnnouncement}
        </div>

        {canResume && !exporting && (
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

        {showOptions && !exporting && (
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
              {platform !== 'generic' && (
                <p className="format-help">
                  Formatted for import into {platform === 'quickbooks' ? 'QuickBooks Online' : 'Xero'}.
                </p>
              )}
              {transactions.length > 10000 && (
                <p className="warning">
                  Progress will be shown for large exports
                </p>
              )}
            </div>

            <button className="action-button primary" onClick={handleExport}>
              Download {platform === 'generic' ? 'CSV' : 'import file'}
            </button>

            <button className="action-button report" onClick={handleReport}>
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

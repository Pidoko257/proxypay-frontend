import { Transaction } from './api'
import { checkpointManager } from './exportCheckpoint'
import type { ExportCheckpoint } from './exportCheckpoint'

export interface ExportOptions {
  filename?: string
  includeAuditTrail?: boolean
}

export interface ChunkedExportProgress {
  processedCount: number
  totalCount: number
  percentComplete: number
  checkpointId: string
}

/**
 * Converts transaction data to CSV format
 * Respects active filters and handles large datasets
 * Supports chunked processing with checkpoint recovery
 */
export class CSVExporter {
  private static readonly CHUNK_SIZE = 500 // Process 500 transactions per chunk
  private static readonly SAVE_INTERVAL = 10 // Save checkpoint every 10 chunks

  static getCSVHeaders(includeAuditTrail: boolean = false): string[] {
    const headers = [
      'ID',
      'Reference',
      'Stellar Hash',
      'Mobile Money Reference',
      'Amount',
      'Fee',
      'Platform Fee',
      'Network Fee',
      'Provider Fee',
      'Status',
      'Provider',
      'Timestamp',
      'Settled At',
      'Failure Reason',
    ]

    if (includeAuditTrail) {
      headers.push('Audit Trail')
    }

    return headers
  }

  static generateCSV(
    transactions: Transaction[],
    includeAuditTrail: boolean = false
  ): string {
    if (transactions.length === 0) {
      return ''
    }

    const headers = this.getCSVHeaders(includeAuditTrail)
    const rows: string[] = [headers.map(h => this.escapeCsvValue(h)).join(',')]

    for (const tx of transactions) {
      rows.push(this.transactionToCSVRow(tx, includeAuditTrail))
    }

    return rows.join('\n')
  }

  /**
   * Generate CSV with checkpoint support for resumable exports
   * Returns a checkpoint ID that can be used to resume if the process fails
   */
  static async generateCSVChunked(
    transactions: Transaction[],
    includeAuditTrail: boolean = false,
    onProgress?: (progress: ChunkedExportProgress) => void
  ): Promise<{ csv: string; checkpointId: string }> {
    if (transactions.length === 0) {
      return { csv: '', checkpointId: '' }
    }

    const checkpointId = checkpointManager.generateCheckpointId()
    const totalCount = transactions.length
    let processedCount = 0
    let chunkCount = 0

    // Create initial checkpoint
    const csvChunks: string[] = [
      this.getCSVHeaders(includeAuditTrail).map(h => this.escapeCsvValue(h)).join(',')
    ]

    const checkpoint: ExportCheckpoint = {
      id: checkpointId,
      startedAt: Date.now(),
      lastCheckpointAt: Date.now(),
      processedCount: 0,
      totalCount,
      csvChunks,
      status: 'in_progress',
      metadata: {
        includeAuditTrail,
      },
    }

    await checkpointManager.saveCheckpoint(checkpoint)

    // Process transactions in chunks
    for (let i = 0; i < transactions.length; i += this.CHUNK_SIZE) {
      const chunk = transactions.slice(i, i + this.CHUNK_SIZE)
      
      for (const tx of chunk) {
        csvChunks.push(this.transactionToCSVRow(tx, includeAuditTrail))
        processedCount++
      }

      chunkCount++

      // Save checkpoint periodically
      if (chunkCount % this.SAVE_INTERVAL === 0 || processedCount === totalCount) {
        checkpoint.processedCount = processedCount
        checkpoint.lastCheckpointAt = Date.now()
        checkpoint.csvChunks = csvChunks
        await checkpointManager.saveCheckpoint(checkpoint)
      }

      // Report progress
      if (onProgress) {
        onProgress({
          processedCount,
          totalCount,
          percentComplete: (processedCount / totalCount) * 100,
          checkpointId,
        })
      }

      // Yield to prevent blocking UI
      await new Promise((resolve) => setTimeout(resolve, 0))
    }

    // Mark checkpoint as completed
    checkpoint.status = 'completed'
    await checkpointManager.saveCheckpoint(checkpoint)

    const csv = csvChunks.join('\n')
    return { csv, checkpointId }
  }

  /**
   * Resume a previous export from a checkpoint
   */
  static async resumeExportFromCheckpoint(
    checkpointId: string,
    transactions: Transaction[],
    onProgress?: (progress: ChunkedExportProgress) => void
  ): Promise<{ csv: string; checkpointId: string } | null> {
    const checkpoint = await checkpointManager.getCheckpoint(checkpointId)
    if (!checkpoint) return null

    const totalCount = checkpoint.totalCount
    let processedCount = checkpoint.processedCount
    let chunkCount = 0

    const csvChunks = [...checkpoint.csvChunks]
    const includeAuditTrail = checkpoint.metadata.includeAuditTrail

    // Continue processing from where we left off
    for (let i = checkpoint.processedCount; i < transactions.length; i += this.CHUNK_SIZE) {
      const chunk = transactions.slice(i, i + this.CHUNK_SIZE)
      
      for (const tx of chunk) {
        csvChunks.push(this.transactionToCSVRow(tx, includeAuditTrail))
        processedCount++
      }

      chunkCount++

      // Save checkpoint periodically
      if (chunkCount % this.SAVE_INTERVAL === 0 || processedCount === totalCount) {
        checkpoint.processedCount = processedCount
        checkpoint.lastCheckpointAt = Date.now()
        checkpoint.csvChunks = csvChunks
        await checkpointManager.saveCheckpoint(checkpoint)
      }

      // Report progress
      if (onProgress) {
        onProgress({
          processedCount,
          totalCount,
          percentComplete: (processedCount / totalCount) * 100,
          checkpointId,
        })
      }

      // Yield to prevent blocking UI
      await new Promise((resolve) => setTimeout(resolve, 0))
    }

    // Mark checkpoint as completed
    checkpoint.status = 'completed'
    checkpoint.processedCount = totalCount
    await checkpointManager.saveCheckpoint(checkpoint)

    const csv = csvChunks.join('\n')
    return { csv, checkpointId }
  }

  /**
   * Convert a single transaction to CSV row format
   */
  private static transactionToCSVRow(
    tx: Transaction,
    includeAuditTrail: boolean
  ): string {
    const row = [
      tx.id,
      tx.reference,
      tx.stellarHash,
      tx.mobileMoneyReference,
      tx.amount,
      tx.fee,
      tx.feeBreakdown.platformFee,
      tx.feeBreakdown.networkFee,
      tx.feeBreakdown.providerFee,
      tx.status,
      tx.provider,
      tx.timestamp,
      tx.settledAt || '',
      tx.failureReason || '',
    ]

    if (includeAuditTrail) {
      const auditStr = tx.auditTrail
        .map(
          (e) =>
            `[${e.timestamp}] ${e.event}: ${e.details} (${e.actor})`
        )
        .join('; ')
      row.push(auditStr)
    }

    return row.map((value) => this.escapeCsvValue(String(value), typeof value === 'string')).join(',')
  }

  static downloadCSV(
    csvContent: string,
    filename: string = 'transactions.csv'
  ): void {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)

    link.setAttribute('href', url)
    link.setAttribute('download', filename)
    link.style.visibility = 'hidden'

    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    URL.revokeObjectURL(url)
  }

  /**
   * Escapes CSV values to handle commas, quotes, and newlines
   */
  private static escapeCsvValue(value: string, untrustedText = false): string {
    const safeValue =
      untrustedText && /^[\s\u0000-\u001f]*[=+\-@]/.test(value)
        ? `'${value}`
        : value
    if (safeValue.includes(',') || safeValue.includes('"') || /[\r\n]/.test(safeValue)) {
      return `"${safeValue.replace(/"/g, '""')}"` // Escape quotes by doubling
    }
    return safeValue
  }

  /**
   * Generates a timestamp-based filename
   */
  static generateFilename(prefix: string = 'transactions'): string {
    const now = new Date()
    const timestamp = now.toISOString().split('T')[0] // YYYY-MM-DD format
    const time = now.toTimeString().split(' ')[0].replace(/:/g, '-') // HH-MM-SS format
    return `${prefix}_${timestamp}_${time}.csv`
  }
}

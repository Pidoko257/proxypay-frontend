import { describe, it, expect, vi } from 'vitest'
import { CSVExporter } from '../csv'
import type { ChunkedExportProgress } from '../csv'
import type { Transaction } from '../api'

// Mock checkpoint manager
vi.mock('../exportCheckpoint', () => ({
  checkpointManager: {
    generateCheckpointId: () => 'test_checkpoint_123',
    saveCheckpoint: vi.fn().mockResolvedValue(undefined),
    getCheckpoint: vi.fn().mockResolvedValue(null),
    deleteCheckpoint: vi.fn().mockResolvedValue(undefined),
  },
}))

describe('CSVExporter Chunked Export', () => {
  const createMockTransaction = (id: string): Transaction => ({
    id,
    reference: `REF-${id}`,
    stellarHash: `HASH-${id}`,
    mobileMoneyReference: `MM-${id}`,
    amount: 1000,
    fee: 10,
    feeBreakdown: {
      platformFee: 5,
      networkFee: 3,
      providerFee: 2,
    },
    status: 'completed',
    provider: 'provider1',
    timestamp: new Date().toISOString(),
    settledAt: new Date().toISOString(),
    failureReason: null,
    auditTrail: [],
  })

  it('should generate CSV headers correctly', () => {
    const headers = CSVExporter.getCSVHeaders(false)
    expect(headers).toContain('ID')
    expect(headers).toContain('Reference')
    expect(headers).toContain('Status')
    expect(headers).not.toContain('Audit Trail')
  })

  it('should include audit trail header when requested', () => {
    const headers = CSVExporter.getCSVHeaders(true)
    expect(headers).toContain('Audit Trail')
  })

  it('should track progress correctly during chunked export', async () => {
    const mockTransactions = Array.from({ length: 100 }, (_, i) =>
      createMockTransaction(`tx-${i}`)
    )

    const progressUpdates: ChunkedExportProgress[] = []

    const { csv, checkpointId } = await CSVExporter.generateCSVChunked(
      mockTransactions,
      false,
      (progress) => progressUpdates.push(progress)
    )

    expect(checkpointId).toBe('test_checkpoint_123')
    expect(csv.split('\n')).toHaveLength(101)
    expect(progressUpdates.length).toBeGreaterThan(0)
    expect(progressUpdates[progressUpdates.length - 1].percentComplete).toBe(100)
  })

  it('should handle empty transaction list', () => {
    const csv = CSVExporter.generateCSV([], false)
    expect(csv).toBe('')
  })

  it('should escape CSV values correctly', () => {
    const mockTx = createMockTransaction('test')
    mockTx.reference = 'REF, with, commas'
    
    const csv = CSVExporter.generateCSV([mockTx], false)
    expect(csv).toContain('"REF, with, commas"')
  })

  it('should escape quotes in CSV values', () => {
    const mockTx = createMockTransaction('test')
    mockTx.reference = 'REF"with"quotes'
    
    const csv = CSVExporter.generateCSV([mockTx], false)
    expect(csv).toContain('REF""with""quotes')
  })

  it('should generate proper filename with timestamp', () => {
    const filename = CSVExporter.generateFilename('transactions')
    expect(filename).toMatch(/^transactions_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.csv$/)
  })
})

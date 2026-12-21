import React, { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ExternalLink, Printer, X, ChevronDown, ChevronRight } from 'lucide-react'
import { Transaction } from '../services/api'
import { printTransactionReceipt } from '../services/print'
import { safeClassToken, sanitizeApiText } from '../utils/sanitize'
import '../styles/TransactionDrawer.css'
import { logger } from '../utils/logger'

interface TransactionDrawerProps {
  transaction: Transaction | null
  isOpen: boolean
  loading: boolean
  error: string | null
  onClose: () => void
  onCancel?: () => void
  fullPage?: boolean
  onOpenFullPage?: () => void
}

export const TransactionDrawer: React.FC<TransactionDrawerProps> = ({
  transaction,
  isOpen,
  loading,
  error,
  onClose,
  onCancel,
  fullPage = false,
  onOpenFullPage,
}) => {
  const [headersExpanded, setHeadersExpanded] = useState(true)
  const [bodyExpanded, setBodyExpanded] = useState(true)

  const handlePrint = () => {
    if (window.confirm('Open the print dialog for this transaction?')) {
      window.print()
    }
  }

  // Handle Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  // Prevent body scroll when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen])

  if (!transaction) return null

  const handlePrintReceipt = () => {
    try {
      printTransactionReceipt(transaction)
    } catch (error) {
      logger.error('Receipt generation failed:', error)
      alert(error instanceof Error ? error.message : 'Failed to generate receipt')
    }
  }

  // Group status metadata separately from headers/body for scanning.
  const statusMetadata: Array<{ label: string; value: React.ReactNode }> = [
    {
      label: 'Status',
      value: (
        <span className={`status-badge status-${safeClassToken(transaction.status)}`}>
          {sanitizeApiText(transaction.status)}
        </span>
      ),
    },
    { label: 'Provider', value: sanitizeApiText(transaction.provider).toUpperCase() },
    { label: 'Reference', value: sanitizeApiText(transaction.reference) },
    {
      label: 'Created',
      value: format(new Date(transaction.timestamp), 'PPpp'),
    },
    ...(transaction.settledAt
      ? [
          {
            label: 'Settled',
            value: format(new Date(transaction.settledAt), 'PPpp'),
          },
        ]
      : []),
  ]

  // Sort header names consistently (case-insensitive alphabetical).
  const sortedHeaders = Object.entries(transaction.headers ?? {}).sort(([a], [b]) =>
    a.toLowerCase().localeCompare(b.toLowerCase())
  )

  return (
    <>
      {/* Overlay — rendered before drawer in DOM; use .visible class instead of
          the broken `~ sibling` combinator which would require overlay after drawer */}
      <div
        className={`drawer-overlay${isOpen ? ' visible' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <div
        className={`transaction-drawer ${isOpen ? 'open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Transaction Details"
      >
        {/* Fixed Header — always visible */}
        <header className="drawer-header">
          <h2>Transaction Details</h2>
          <button
            className="close-button"
            onClick={onClose}
            aria-label="Close drawer"
          >
            <X size={24} />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="drawer-content">
          {loading ? (
            <>
              <TransactionDetailSkeleton />
              {onCancel && (
                <button
                  type="button"
                  className="close-footer-button"
                  onClick={onCancel}
                >
                  Cancel
                </button>
              )}
            </>
          ) : error ? (
            <div className="drawer-error" role="alert">
              {sanitizeApiText(error)}
            </div>
          ) : (
            <>
          {/* Status Metadata — grouped separately for quick scanning */}
          <section className="detail-section status-metadata-section">
            <h3>Status</h3>
            <div className="status-metadata-grid">
              {statusMetadata.map((item) => (
                <div key={item.label} className="status-metadata-item">
                  <label>{item.label}</label>
                  <div className="status-metadata-value">{item.value}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Basic Info */}
          <section className="detail-section">
            <h3>Basic Information</h3>
            <div className="detail-grid">
              <div className="detail-item">
                <label>Transaction ID</label>
                <code className="monospace">{sanitizeApiText(transaction.id)}</code>
              </div>
              <div className="detail-item">
                <label>Reference</label>
                <p>{sanitizeApiText(transaction.reference)}</p>
              </div>
              <div className="detail-item">
                <label>Status</label>
                <span className={`status-badge status-${safeClassToken(transaction.status)}`}>
                  {sanitizeApiText(transaction.status)}
                </span>
              </div>
              <div className="detail-item">
                <label>Provider</label>
                <p>{sanitizeApiText(transaction.provider).toUpperCase()}</p>
              </div>
            </div>
          </section>

          {/* Blockchain Info */}
          <section className="detail-section">
            <h3>Blockchain &amp; Mobile Money</h3>
            <div className="detail-grid">
              <div className="detail-item">
                <label>Stellar Transaction Hash</label>
                <code className="monospace stellar-hash">
                  {sanitizeApiText(transaction.stellarHash)}
                </code>
              </div>
              <div className="detail-item">
                <label>Mobile Money Reference</label>
                <code className="monospace">{sanitizeApiText(transaction.mobileMoneyReference)}</code>
              </div>
            </div>
          </section>

            {/* Amount & Fees */}
          {(() => {
            const rawPlatform = transaction.feeBreakdown.platformFee
            const rawNetwork = transaction.feeBreakdown.networkFee
            const rawProvider = transaction.feeBreakdown.providerFee
            const rawSum = rawPlatform + rawNetwork + rawProvider
            const totalCents = Math.round(
              (Number.isFinite(transaction.fee) && transaction.fee > 0 ? transaction.fee : rawSum) * 100
            )
            const platformCents = Math.round(rawPlatform * 100)
            const networkCents = Math.round(rawNetwork * 100)
            const providerCents = totalCents - platformCents - networkCents
            return (
          <section className="detail-section">
            <h3>Amount &amp; Fees</h3>
            <div className="detail-grid">
              <div className="detail-item">
                <label>Amount</label>
                <p className="amount-highlight">
                  ${transaction.amount.toFixed(2)}
                </p>
              </div>
              <div className="detail-item">
                <label>Total Fee</label>
                <p>${(totalCents / 100).toFixed(2)}</p>
              </div>
            </div>

            {/* Fee Breakdown */}
            <div className="fee-breakdown">
              <h4>Fee Breakdown</h4>
              <div className="breakdown-items">
                <div className="breakdown-item">
                  <span>Platform Fee</span>
                  <span>${(platformCents / 100).toFixed(2)}</span>
                </div>
                <div className="breakdown-item">
                  <span>Network Fee</span>
                  <span>${(networkCents / 100).toFixed(2)}</span>
                </div>
                <div className="breakdown-item">
                  <span>Provider Fee</span>
                  <span>${(providerCents / 100).toFixed(2)}</span>
                </div>
              </div>
            </div>
          </section>
            )
          })()}

          {/* Timestamps */}
          <section className="detail-section">
            <h3>Timestamps</h3>
            <div className="detail-grid">
              <div className="detail-item">
                <label>Created</label>
                <p>{format(new Date(transaction.timestamp), 'PPpp')}</p>
              </div>
              {transaction.settledAt && (
                <div className="detail-item">
                  <label>Settled</label>
                  <p>{format(new Date(transaction.settledAt), 'PPpp')}</p>
                </div>
              )}
            </div>
          </section>

          {/* Headers */}
          {sortedHeaders.length > 0 && (
            <section className="detail-section">
              <button
                className="section-toggle"
                onClick={() => setHeadersExpanded((v) => !v)}
                aria-expanded={headersExpanded}
              >
                {headersExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                <h3>Headers</h3>
              </button>
              {headersExpanded && (
                <div className="headers-list">
                  {sortedHeaders.map(([key, value]) => (
                    <div key={key} className="header-row">
                      <span className="header-key">{sanitizeApiText(key)}</span>
                      <code className="monospace header-value">{sanitizeApiText(value)}</code>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Body */}
          {transaction.body && (
            <section className="detail-section">
              <button
                className="section-toggle"
                onClick={() => setBodyExpanded((v) => !v)}
                aria-expanded={bodyExpanded}
              >
                {bodyExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                <h3>Body</h3>
              </button>
              {bodyExpanded && (
                <pre className="monospace body-content">
                  {sanitizeApiText(
                    typeof transaction.body === 'string'
                      ? transaction.body
                      : JSON.stringify(transaction.body, null, 2)
                  )}
                </pre>
              )}
            </section>
          )}
            </>
          )}
        </div>

        {/* Fixed Footer — actions */}
        <footer className="drawer-footer">
          <button className="btn-secondary" onClick={handlePrintReceipt}>
            <Printer size={16} /> Print Receipt
          </button>
          {!fullPage && onOpenFullPage && (
            <button className="btn-primary" onClick={onOpenFullPage}>
              <ExternalLink size={16} /> Open Full Page
            </button>
          )}
        </footer>
      </div>
    </>
  )
}

const TransactionDetailSkeleton: React.FC = () => (
  <div className="drawer-skeleton" aria-busy="true">
    <div className="skeleton-line skeleton-title" />
    <div className="skeleton-line" />
    <div className="skeleton-line" />
    <div className="skeleton-line skeleton-short" />
  </div>
)

export default TransactionDrawer

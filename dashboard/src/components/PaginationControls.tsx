import React from 'react'

export interface PaginationControlsProps {
  /** 1-based current page */
  currentPage: number
  totalPages: number
  onPageChange: (page: number) => void
  disabled?: boolean
}

/**
 * Pagination controls with page context for screen readers (#1113).
 *
 * Buttons announce e.g. "Previous page, page 2 of 5" instead of a bare
 * "Previous", and the current position is exposed via an aria-live status.
 */
export const PaginationControls: React.FC<PaginationControlsProps> = ({
  currentPage,
  totalPages,
  onPageChange,
  disabled = false,
}) => {
  const safeTotal = Math.max(1, Math.floor(totalPages) || 1)
  const safeCurrent = Math.min(Math.max(1, Math.floor(currentPage) || 1), safeTotal)
  const hasPrevious = safeCurrent > 1
  const hasNext = safeCurrent < safeTotal

  if (safeTotal <= 1) return null

  return (
    <nav aria-label="Pagination" className="pagination-controls">
      <button
        type="button"
        className="pagination-controls__button"
        onClick={() => onPageChange(safeCurrent - 1)}
        disabled={disabled || !hasPrevious}
        aria-label={`Previous page, page ${safeCurrent} of ${safeTotal}`}
      >
        Previous
      </button>
      <span
        className="pagination-controls__status"
        role="status"
        aria-live="polite"
        aria-label={`Page ${safeCurrent} of ${safeTotal}`}
      >
        Page {safeCurrent} of {safeTotal}
      </span>
      <button
        type="button"
        className="pagination-controls__button"
        onClick={() => onPageChange(safeCurrent + 1)}
        disabled={disabled || !hasNext}
        aria-label={`Next page, page ${safeCurrent} of ${safeTotal}`}
      >
        Next
      </button>
    </nav>
  )
}

export default PaginationControls

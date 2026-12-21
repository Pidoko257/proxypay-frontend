import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PaginationControls } from '../PaginationControls'

describe('PaginationControls (#1113)', () => {
  it('announces previous/next with current page and total pages', () => {
    render(
      <PaginationControls currentPage={2} totalPages={5} onPageChange={vi.fn()} />,
    )
    expect(
      screen.getByRole('button', { name: 'Previous page, page 2 of 5' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Next page, page 2 of 5' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Page 2 of 5')).toBeInTheDocument()
  })

  it('disables previous on the first page and next on the last page', () => {
    const { rerender } = render(
      <PaginationControls currentPage={1} totalPages={3} onPageChange={vi.fn()} />,
    )
    expect(screen.getByRole('button', { name: /Previous page/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Next page/ })).not.toBeDisabled()

    rerender(
      <PaginationControls currentPage={3} totalPages={3} onPageChange={vi.fn()} />,
    )
    expect(screen.getByRole('button', { name: /Previous page/ })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: /Next page/ })).toBeDisabled()
  })

  it('reports the requested page', () => {
    const onPageChange = vi.fn()
    render(
      <PaginationControls currentPage={2} totalPages={5} onPageChange={onPageChange} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Next page/ }))
    expect(onPageChange).toHaveBeenCalledWith(3)
    fireEvent.click(screen.getByRole('button', { name: /Previous page/ }))
    expect(onPageChange).toHaveBeenCalledWith(1)
  })
})

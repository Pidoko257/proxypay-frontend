import { create } from 'zustand'
import { Transaction, TransactionFilters, proxyPayAPI } from '../services/api'
import { showRetryToast } from '../components/RetryToast'
import { validateDateRange } from '../utils/dateValidation'

interface TransactionStore {
  transactions: Transaction[]
  selectedTransaction: Transaction | null
  loading: boolean
  retrying: boolean
  detailLoading: boolean
  error: string | null
  detailError: string | null
  total: number
  filters: TransactionFilters
  
  // Actions
  fetchTransactions: (filters: TransactionFilters) => Promise<void>
  retryTransactions: () => Promise<void>
  fetchTransactionDetail: (id: string, options?: { signal?: AbortSignal }) => Promise<void>
  setSelectedTransaction: (tx: Transaction | null) => void
  setFilters: (filters: Partial<TransactionFilters>) => void
  resetFilters: () => void
  clearError: () => void
}

const FILTER_STORAGE_KEY = 'proxypay_transaction_filters:v1'

const defaultFilters: TransactionFilters = {
  limit: 50,
  offset: 0,
}

const loadPersistedFilters = (): TransactionFilters => {
  if (typeof localStorage === 'undefined') return defaultFilters
  try {
    const raw = localStorage.getItem(FILTER_STORAGE_KEY)
    if (!raw) return defaultFilters
    const parsed = JSON.parse(raw) as Partial<TransactionFilters>
    if (!parsed || typeof parsed !== 'object') return defaultFilters
    return { ...defaultFilters, ...parsed }
  } catch {
    return defaultFilters
  }
}

const savePersistedFilters = (filters: TransactionFilters): void => {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filters))
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

// Filter keys that, when changed, invalidate the current pagination offset.
const paginationResetKeys: (keyof TransactionFilters)[] = [
  'search',
  'status',
  'startDate',
  'endDate',
  'provider',
]

let latestDetailRequest = 0
let latestListRequest = 0
let listAbortController: AbortController | null = null
let detailAbortController: AbortController | null = null

const isAbortError = (error: unknown): boolean =>
  error instanceof Error &&
  (error.name === 'AbortError' || error.name === 'CanceledError')

const isValidTransactionId = (id: string): boolean =>
  id.length === 36 &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)

/**
 * Filters that are applied server-side. When any of these are set, the
 * server `total` reflects the filtered result set, not the unfiltered
 * dataset. Client-side counts (e.g. `transactions.length`) only ever
 * reflect the rows currently loaded in the client.
 */
const REMOTE_FILTER_KEYS: (keyof TransactionFilters)[] = [
  'status',
  'provider',
  'currency',
  'startDate',
  'endDate',
  'search',
]

export const hasRemoteFilters = (filters: TransactionFilters): boolean =>
  REMOTE_FILTER_KEYS.some((key) => {
    const value = filters[key]
    return value !== undefined && value !== null && value !== ''
  })

export const useTransactionStore = create<TransactionStore>((set, get) => ({
  transactions: [],
  selectedTransaction: null,
  loading: false,
  retrying: false,
  detailLoading: false,
  error: null,
  detailError: null,
  total: 0,
  filters: loadPersistedFilters(),

  fetchTransactions: async (filters: TransactionFilters) => {
    // Validate date filters before making the API call
    let validatedFilters = filters
    if (filters.startDate || filters.endDate) {
      try {
        const validatedDates = validateDateRange(filters.startDate, filters.endDate)
        validatedFilters = { ...filters, ...validatedDates }
      } catch (error) {
        console.error('Date validation error in fetchTransactions:', error instanceof Error ? error.message : error)
        // If validation fails, exclude the invalid dates
        const { startDate, endDate, ...restFilters } = filters
        validatedFilters = restFilters as TransactionFilters
      }
    }

    listAbortController?.abort()
    const controller = new AbortController()
    listAbortController = controller
    const requestId = ++latestListRequest
    set({ loading: true, retrying: false, error: null })
    try {
      const result = await (
        proxyPayAPI.getTransactions as (
          f: TransactionFilters,
          opts?: { signal?: AbortSignal }
        ) => Promise<{ data: Transaction[]; total: number }>
      )(validatedFilters, { signal: controller.signal })
      if (requestId !== latestListRequest || controller.signal.aborted) return
      set({
        transactions: result.data,
        total: result.total,
        filters: validatedFilters,
        loading: false,
      })
    } catch (error) {
      if (
        requestId !== latestListRequest ||
        controller.signal.aborted ||
        isAbortError(error)
      ) {
        return
      }
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to fetch transactions'
      set({ error: errorMessage, loading: false })

      // Issue #600 — show error toast with retry button
      showRetryToast({
        message: 'Failed to load transactions.',
        label: 'GET /transactions',
        onRetry: () => proxyPayAPI.getTransactions(validatedFilters),
        onSuccess: (result) => {
          set({
            transactions: result.data,
            total: result.total,
            filters: validatedFilters,
            loading: false,
            error: null,
          })
        },
      })
    }
  },

  retryTransactions: async () => {
    listAbortController?.abort()
    const controller = new AbortController()
    listAbortController = controller
    const { filters, transactions } = get()
    const requestId = ++latestListRequest
    // Distinguish retry loading from the initial skeleton: keep existing rows
    // visible and only flag `retrying` when there is data already on screen.
    set({ retrying: transactions.length > 0, loading: transactions.length === 0, error: null })
    try {
      const result = await (
        proxyPayAPI.getTransactions as (
          f: TransactionFilters,
          opts?: { signal?: AbortSignal }
        ) => Promise<{ data: Transaction[]; total: number }>
      )(filters, { signal: controller.signal })
      if (requestId !== latestListRequest || controller.signal.aborted) return
      set({
        transactions: result.data,
        // `total` is the server-reported count for the current filter set.
        // It is NOT the number of rows loaded in the client.
        total: result.total,
        filters,
        loading: false,
        retrying: false,
      })
    } catch (error) {
      if (
        requestId !== latestListRequest ||
        controller.signal.aborted ||
        isAbortError(error)
      ) {
        return
      }
      // Preserve existing rows when a retry fails and rows are already present.
      set({
        error: error instanceof Error ? error.message : 'Failed to fetch transactions',
        loading: false,
        retrying: false,
      })
    }
  },

  fetchTransactionDetail: async (id: string, options?: { signal?: AbortSignal }) => {
    detailAbortController?.abort()
    const controller = new AbortController()
    detailAbortController = controller
    if (options?.signal) {
      if (options.signal.aborted) {
        controller.abort()
      } else {
        options.signal.addEventListener('abort', () => controller.abort(), {
          once: true,
        })
      }
    }

    const requestId = ++latestDetailRequest
    if (!isValidTransactionId(id)) {
      set({
        detailLoading: false,
        detailError: 'Invalid transaction ID. Expected a UUID.',
      })
      return
    }

    set({ detailLoading: true, detailError: null })
    try {
      const transaction = await (
        proxyPayAPI.getTransactionDetail as (
          txId: string,
          opts?: { signal?: AbortSignal }
        ) => Promise<Transaction>
      )(id, { signal: controller.signal })
      let statusHistory = transaction.statusHistory || []
      if (statusHistory.length === 0 && !controller.signal.aborted) {
        try {
          statusHistory = await (
            proxyPayAPI.getStatusHistory as (
              txId: string,
              opts?: { signal?: AbortSignal }
            ) => Promise<Transaction['statusHistory']>
          )(id, { signal: controller.signal }) ?? []
        } catch (historyError) {
          if (controller.signal.aborted || isAbortError(historyError)) return
          statusHistory = transaction.statusHistory || []
        }
      }
      if (requestId !== latestDetailRequest || controller.signal.aborted) return
      set({
        selectedTransaction: { ...transaction, statusHistory },
        detailLoading: false,
      })
    } catch (error) {
      if (
        requestId !== latestDetailRequest ||
        controller.signal.aborted ||
        isAbortError(error)
      ) {
        return
      }
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to fetch transaction details'
      set({ detailError: errorMessage, detailLoading: false })

      // Issue #600 — retry button for detail fetch failures
      showRetryToast({
        message: 'Failed to load transaction details.',
        label: `GET /transactions/${id}`,
        onRetry: () => proxyPayAPI.getTransactionDetail(id),
        onSuccess: (transaction) => {
          set({ selectedTransaction: transaction, detailLoading: false, detailError: null })
        },
      })
    }
  },

  setSelectedTransaction: (tx: Transaction | null) => {
    latestDetailRequest += 1
    if (!tx) {
      detailAbortController?.abort()
      detailAbortController = null
    }
    set({ selectedTransaction: tx, detailError: null })
  },

  setFilters: (newFilters: Partial<TransactionFilters>) => {
    set((state) => {
      // Validate and normalize date filters before storing
      let validatedFilters = { ...newFilters }
      if ('startDate' in newFilters || 'endDate' in newFilters) {
        try {
          const validatedDates = validateDateRange(
            newFilters.startDate,
            newFilters.endDate
          )
          validatedFilters = { ...validatedFilters, ...validatedDates }
        } catch (error) {
          // Log validation error but don't break the flow
          console.error('Date validation error:', error instanceof Error ? error.message : error)
          // If validation fails, remove the invalid dates from the update
          validatedFilters = { ...validatedFilters }
          delete validatedFilters.startDate
          delete validatedFilters.endDate
        }
      }

      const filterChanged = paginationResetKeys.some(
        (key) => key in validatedFilters && validatedFilters[key] !== state.filters[key]
      )

      // Reset to the first page when a meaningful filter changes, unless the
      // caller explicitly provides an offset (e.g. pagination navigation).
      const offset =
        validatedFilters.offset ?? (filterChanged ? 0 : state.filters.offset)

      const updatedFilters = { ...state.filters, ...validatedFilters, offset }
      savePersistedFilters(updatedFilters)
      return {
        filters: updatedFilters,
      }
    })
  },

  resetFilters: () => {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(FILTER_STORAGE_KEY)
      } catch {
        // Ignore storage removal errors
      }
    }
    set({ filters: defaultFilters })
  },

  clearError: () => {
    set({ error: null })
  },
}))

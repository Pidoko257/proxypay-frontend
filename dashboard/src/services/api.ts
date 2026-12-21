import axios, { AxiosInstance, AxiosError } from 'axios'
import { recordPerformanceMetric } from './performance'
import { useInterceptorLogStore } from '../stores/interceptorLogStore'
import { useApiConfigStore } from '../stores/apiConfigStore'
import { csrfHeaders } from './csrf'
import { getAuthToken } from '../auth/sessionToken'

export type TransactionStatus =
  | 'pending'
  | 'settled'
  | 'failed'
  | 'processing'
  | 'cancelled'
  | 'refunded'
  | 'duplicate'
  | (string & {})

export interface StatusTransition {
  id?: string
  fromStatus?: TransactionStatus | null
  toStatus: TransactionStatus
  timestamp: string
  actor?: string
  reason?: string
  details?: string
}

export interface AuditEvent {
  timestamp: string
  event: string
  details: string
  actor: string
  fromStatus?: TransactionStatus | null
  toStatus?: TransactionStatus
  reason?: string
}

export interface Transaction {
  id: string
  reference: string
  stellarHash: string
  mobileMoneyReference: string
  amount: number
  fee: number
  feeBreakdown: {
    platformFee: number
    networkFee: number
    providerFee: number
  }
  status: TransactionStatus
  provider: 'vodafone' | 'mtn' | 'airtel'
  timestamp: string
  settledAt?: string
  failureReason?: string
  auditTrail: AuditEvent[]
  statusHistory?: StatusTransition[]
  statusChanges?: StatusTransition[]
  duplicateOf?: string
  isDuplicate?: boolean
  mergedIntoId?: string
}

export interface TransactionFilters {
  dateFrom?: string
  dateTo?: string
  status?: string
  /** Single provider (legacy, kept for API compat) */
  provider?: string
  /** Multi-select providers for UI filtering (#495) */
  providers?: Array<'vodafone' | 'mtn' | 'airtel'>
  limit?: number
  offset?: number
}

export type DuplicateMatchReason =
  | 'stellarHash'
  | 'mobileMoneyReference'
  | 'reference'
  | 'transactionFingerprint'
  | 'manual'

export interface DuplicateTransactionGroup {
  id: string
  transactionIds: string[]
  canonicalId: string
  transactions: Transaction[]
  reason: DuplicateMatchReason
  confidence: number
  markedAsDuplicate?: boolean
}

export interface DuplicateMarkRequest {
  transactionIds: string[]
  duplicateOfId: string
  reason?: string
}

export interface MergeTransactionsRequest {
  canonicalId: string
  duplicateIds: string[]
  actor?: string
  reason?: string
}

export type ExportFrequency = 'daily' | 'weekly' | 'monthly'
export type ExportDeliveryType = 'email' | 'webhook'
export type ExportFormat = 'csv'

export interface ExportDelivery {
  type: ExportDeliveryType
  email?: string
  webhookUrl?: string
}

export interface ExportSchedule {
  id: string
  name: string
  frequency: ExportFrequency
  time: string
  timezone: string
  dayOfWeek?: number
  dayOfMonth?: number
  format: ExportFormat
  includeAuditTrail: boolean
  filters?: TransactionFilters
  delivery: ExportDelivery
  notifyOnCompletion: boolean
  active: boolean
  nextRunAt?: string
  lastRunAt?: string
  createdAt?: string
  updatedAt?: string
}

export type CreateExportSchedule = Omit<ExportSchedule, 'id' | 'nextRunAt' | 'lastRunAt' | 'createdAt' | 'updatedAt'> & {
  id?: string
  nextRunAt?: string
  lastRunAt?: string
}

export interface ExportCompletionNotification {
  id?: string
  scheduleId: string
  message: string
  completedAt: string
}

export interface NotificationSettings {
  eventType: string
  emailEnabled: boolean
  webhookEnabled: boolean
}

export interface NotificationConfig {
  settings: NotificationSettings[]
}

export interface ScheduledExport {
  id: string
  scheduledFor: string
  status: 'scheduled' | 'processing' | 'ready' | 'failed'
}

export interface DashboardNotification {
  id: string
  title: string
  message: string
  createdAt: string
  read: boolean
  actionUrl?: string
}

/**
 * A single OpenAPI validation problem tied to a specific location in the
 * document via a JSON Pointer (RFC 6901) path (#710).
 */
export interface ValidationIssue {
  /** JSON Pointer path, e.g. `/paths/~1transactions~1{id}/get/parameters/0` */
  path: string
  /** Human-readable description of the problem */
  message: string
  /** Optional severity so callers can distinguish warnings from errors */
  severity?: 'error' | 'warning'
  /** Optional keyword that triggered the failure (e.g. `required`, `type`) */
  keyword?: string
}

/**
 * Structured result of validating an OpenAPI document (#710).
 * `valid` is true only when there are no error-severity issues.
 */
export interface ValidationResult {
  valid: boolean
  /** Concise one-line summary suitable for a banner */
  summary: string
  /** Individual issues with field-level JSON Pointer context */
  issues: ValidationIssue[]
}

/**
 * Escape a single JSON Pointer reference token per RFC 6901.
 */
function escapePointerToken(token: string): string {
  return token.replace(/~/g, '~0').replace(/\//g, '~1')
}

/**
 * Build a JSON Pointer from a sequence of path segments.
 */
export function toJsonPointer(segments: Array<string | number>): string {
  if (segments.length === 0) return ''
  return '/' + segments.map((s) => escapePointerToken(String(s))).join('/')
}

/**
 * Normalize a raw validation error (from a validator or API response) into a
 * structured {@link ValidationIssue} with a JSON Pointer path (#710).
 */
export function normalizeValidationIssue(raw: unknown): ValidationIssue {
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>
    const segments = Array.isArray(obj.path)
      ? (obj.path as Array<string | number>)
      : typeof obj.instancePath === 'string'
        ? obj.instancePath.split('/').filter((s) => s.length > 0)
        : typeof obj.path === 'string'
          ? obj.path.split('/').filter((s) => s.length > 0)
          : []
    const message =
      typeof obj.message === 'string' && obj.message.length > 0
        ? obj.message
        : 'Validation failed'
    const issue: ValidationIssue = {
      path: toJsonPointer(segments),
      message,
    }
    if (obj.severity === 'warning' || obj.severity === 'error') {
      issue.severity = obj.severity
    }
    if (typeof obj.keyword === 'string') {
      issue.keyword = obj.keyword
    }
    return issue
  }
  return { path: '', message: String(raw ?? 'Validation failed') }
}

/**
 * Build a concise summary line for a set of validation issues (#710).
 */
export function summarizeValidationIssues(issues: ValidationIssue[]): string {
  const errorCount = issues.filter((i) => i.severity !== 'warning').length
  if (issues.length === 0) return 'Document is valid'
  if (errorCount === 0) {
    return `${issues.length} validation warning${issues.length === 1 ? '' : 's'}`
  }
  return `${errorCount} validation error${errorCount === 1 ? '' : 's'}`
}

/**
 * Parse a validation response payload into a structured {@link ValidationResult}.
 * Falls back to a general failure message when the payload cannot be parsed (#710).
 */
export function parseValidationResult(payload: unknown): ValidationResult {
  try {
    if (payload && typeof payload === 'object') {
      const obj = payload as Record<string, unknown>
      const rawIssues = Array.isArray(obj.issues)
        ? obj.issues
        : Array.isArray(obj.errors)
          ? obj.errors
          : null
      if (rawIssues) {
        const issues = rawIssues.map(normalizeValidationIssue)
        const valid =
          typeof obj.valid === 'boolean'
            ? obj.valid
            : !issues.some((i) => i.severity !== 'warning')
        return {
          valid,
          summary:
            typeof obj.summary === 'string' && obj.summary.length > 0
              ? obj.summary
              : summarizeValidationIssues(issues),
          issues,
        }
      }
      if (typeof obj.message === 'string' && obj.message.length > 0) {
        return {
          valid: false,
          summary: obj.message,
          issues: [{ path: '', message: obj.message }],
        }
      }
    }
  } catch {
    // fall through to safe fallback below
  }
  return {
    valid: false,
    summary: 'Validation failed: unable to parse validation details',
    issues: [],
  }
}

/**
 * Deep clone utility for response data.
 * Uses structuredClone when available (most modern browsers), falls back to JSON.parse/stringify.
 * This prevents one subscriber from mutating response data that affects other subscribers (#XXX).
 */
function deepClone<T>(data: T): T {
  if (data === null || typeof data !== 'object') {
    return data
  }

  // Use structuredClone if available (modern browsers)
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(data)
    } catch (e) {
      // Fall back to JSON method if structuredClone fails
    }
  }

  // Fallback: JSON.parse/stringify (works for plain objects/arrays)
  try {
    return JSON.parse(JSON.stringify(data))
  } catch {
    // If even JSON fails, return the original (this shouldn't happen for API responses)
    return data
  }
}

class ProxyPayAPI {
  private client: AxiosInstance
  private authToken: string | null = null

  constructor(baseURL = '/api') {
    this.client = axios.create({
      baseURL,
      withCredentials: true,
      headers: {
        'Content-Type': 'application/json',
      },
    })

    // #1112 — present the CSRF token on every state-changing request, and
    // the session-scoped auth token (#1111) when one is held client-side.
    this.client.interceptors.request.use((config) => {
      const headers = config.headers as {
        set?: (name: string, value: string) => void
        [name: string]: unknown
      }
      const setHeader = (name: string, value: string) => {
        if (typeof headers.set === 'function') headers.set(name, value)
        else headers[name] = value
      }
      for (const [name, value] of Object.entries(csrfHeaders(config.method))) {
        setHeader(name, value)
      }
      const token = this.authToken ?? getAuthToken()
      if (token && !headers.Authorization && !headers.authorization) {
        setHeader('Authorization', `Bearer ${token}`)
      }
      return config
    })

    // Register response interceptor to clone response data
    // This ensures each subscriber gets their own independent copy
    this.client.interceptors.response.use(
      (response) => {
        // Clone the response data to prevent mutations from affecting other subscribers
        if (response.data) {
          response.data = deepClone(response.data)
        }
        return response
      },
      (error) => {
        // For error responses with data, also clone it
        if (error.response && error.response.data) {
          error.response.data = deepClone(error.response.data)
        }
        return Promise.reject(error)
      }
    )

    // Register request interceptor for logging
    this.client.interceptors.request.use((config) => {
      const store = useInterceptorLogStore.getState()
      const logId = store.addRequest(
        config.method?.toUpperCase() || 'GET',
        config.url || '',
        config.params || {},
        config.headers as Record<string, string>
      )
      ;(config as any).__interceptorLogId = logId
      return config
    })

    // Register response interceptor for logging (must come after cloning)
    this.client.interceptors.response.use(
      (response) => {
        const logId = (response.config as any).__interceptorLogId
        if (logId) {
          const store = useInterceptorLogStore.getState()
          store.resolveRequest(
            logId,
            response.status,
            response.headers as Record<string, string>,
            Date.now() - (new Date((response.config as any).__requestTime || 0).getTime() || Date.now())
          )
        }
        return response
      },
      (error) => {
        const config = error.config || error.response?.config
        const logId = (config as any)?.__interceptorLogId
        if (logId) {
          const store = useInterceptorLogStore.getState()
          const message = error.message || (error.response?.data?.message || 'Request failed')
          store.rejectRequest(
            logId,
            message,
            Date.now() - (new Date((config as any)?.__requestTime || 0).getTime() || Date.now()),
            error.response?.status
          )
        }
        return Promise.reject(error)
      }
    )
  }

  setAuthToken(token: string): void {
    this.authToken = token
    if (token) {
      this.client.defaults.headers.common['Authorization'] = `Bearer ${token}`
    } else {
      delete this.client.defaults.headers.common['Authorization']
    }
  }

  async getTransactions(
    filters: TransactionFilters,
    options?: { signal?: AbortSignal }
  ): Promise<{ data: Transaction[]; total: number }> {
    const startTime = Date.now()
    try {
      const response = await this.client.get<{ data: Transaction[]; total: number }>(
        '/transactions',
        {
          params: filters,
          signal: options?.signal,
        }
      )
      recordPerformanceMetric('api_get_transactions', Date.now() - startTime)
      return response.data
    } catch (error) {
      recordPerformanceMetric('api_get_transactions_error', Date.now() - startTime)
      throw error
    }
  }

  async getTransactionDetail(
    id: string,
    options?: { signal?: AbortSignal }
  ): Promise<Transaction> {
    const startTime = Date.now()
    try {
      const response = await this.client.get<Transaction>(`/transactions/${id}`, {
        signal: options?.signal,
      })
      recordPerformanceMetric('api_get_transaction_detail', Date.now() - startTime)
      return response.data
    } catch (error) {
      recordPerformanceMetric('api_get_transaction_detail_error', Date.now() - startTime)
      throw error
    }
  }

  async getStatusHistory(
    id: string,
    options?: { signal?: AbortSignal }
  ): Promise<StatusTransition[] | undefined> {
    const response = await this.client.get<StatusTransition[]>(
      `/transactions/${id}/status-history`,
      { signal: options?.signal }
    )
    return response.data
  }

  async getTransactionAuditTrail(
    id: string,
    options?: { signal?: AbortSignal }
  ): Promise<AuditEvent[]> {
    const response = await this.client.get<AuditEvent[]>(
      `/transactions/${id}/audit-trail`,
      { signal: options?.signal }
    )
    return response.data
  }

  async getDuplicateTransactions(
    id: string,
    options?: { signal?: AbortSignal }
  ): Promise<DuplicateTransactionGroup[]> {
    const response = await this.client.get<DuplicateTransactionGroup[]>(
      `/transactions/${id}/duplicates`,
      { signal: options?.signal }
    )
    return response.data
  }

  async markAsDuplicate(request: DuplicateMarkRequest): Promise<void> {
    await this.client.post('/transactions/mark-duplicate', request)
  }

  async mergeTransactions(request: MergeTransactionsRequest): Promise<Transaction> {
    const response = await this.client.post<Transaction>(
      '/transactions/merge',
      request
    )
    return response.data
  }

  async getNotifications(options?: { signal?: AbortSignal }): Promise<DashboardNotification[]> {
    const response = await this.client.get<DashboardNotification[]>('/notifications', {
      signal: options?.signal,
    })
    return response.data
  }

  async markNotificationAsRead(id: string): Promise<void> {
    await this.client.patch(`/notifications/${id}/read`)
  }

  async getNotificationSettings(): Promise<NotificationSettings[]> {
    const response = await this.client.get<NotificationSettings[]>('/notification-settings')
    return response.data
  }

  async updateNotificationSettings(settings: NotificationSettings[]): Promise<void> {
    await this.client.put('/notification-settings', { settings })
  }

  async getExportSchedules(): Promise<ExportSchedule[]> {
    const response = await this.client.get<ExportSchedule[]>('/export-schedules')
    return response.data
  }

  async createExportSchedule(schedule: CreateExportSchedule): Promise<ExportSchedule> {
    const response = await this.client.post<ExportSchedule>('/export-schedules', schedule)
    return response.data
  }

  async updateExportSchedule(
    id: string,
    schedule: Partial<CreateExportSchedule>
  ): Promise<ExportSchedule> {
    const response = await this.client.patch<ExportSchedule>(`/export-schedules/${id}`, schedule)
    return response.data
  }

  async deleteExportSchedule(id: string): Promise<void> {
    await this.client.delete(`/export-schedules/${id}`)
  }

  async getScheduledExports(scheduleId: string): Promise<ScheduledExport[]> {
    const response = await this.client.get<ScheduledExport[]>(
      `/export-schedules/${scheduleId}/exports`
    )
    return response.data
  }

  async downloadExport(exportId: string): Promise<Blob> {
    const response = await this.client.get<Blob>(`/exports/${exportId}/download`, {
      responseType: 'blob',
    })
    return response.data
  }
}

// Singleton instance
export const proxyPayAPI = new ProxyPayAPI()

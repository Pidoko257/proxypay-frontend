import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useTransactionStore } from './stores/transactionStore'
import { TransactionsTable } from './components/TransactionsTable'
import { TransactionDrawer } from './components/TransactionDrawer'
import { ExportButton } from './components/ExportButton'
import { NotificationSettings } from './components/NotificationSettings'
import { NotificationCenter } from './components/NotificationCenter'
import { DuplicateReview } from './components/DuplicateReview'
import { PaginationControls } from './components/PaginationControls'
import { ReconciliationTab } from './components/ReconciliationTab'
import { SessionExpirationDialog } from './components/SessionExpirationDialog'
import { ToastNotifications } from './components/ToastNotifications'
import { ComponentRenderDebugPanel } from './components/ComponentRenderDebugPanel'
import { RenderProfiler } from './components/RenderProfiler'
import { PerformanceDashboard } from './components/PerformanceDashboard'
import { canAccess } from './auth/access'
import { useSessionExpiration } from './hooks/useSessionExpiration'
import { useFeatureFlagStore } from './stores/featureFlagStore'
import { useToastStore } from './stores/toastStore'
import type { Transaction } from './services/api'
import type { TransactionMergeResult } from './services/duplicateDetection'
import './App.css'

type Page = 'transactions' | 'reconciliation' | 'settings' | 'performance'

const VALID_PAGES: Page[] = ['transactions', 'reconciliation', 'settings', 'performance']

function readPageFromUrl(): Page {
  if (typeof window === 'undefined') return 'transactions'
  const page = new URLSearchParams(window.location.search).get('page')
  return page && (VALID_PAGES as string[]).includes(page) ? (page as Page) : 'transactions'
}

function stripSearchDialogHash(hash: string): string {
  if (!hash) return ''
  const lower = hash.toLowerCase()
  if (
    lower === '#search' ||
    lower.startsWith('#search-') ||
    lower.startsWith('#search=') ||
    lower.startsWith('#portal-search')
  ) {
    return ''
  }
  return hash
}

function writePageToUrl(page: Page) {
  if (typeof window === 'undefined') return
  const params = new URLSearchParams(window.location.search)
  if (page === 'transactions') {
    params.delete('page')
  } else {
    params.set('page', page)
  }
  const query = params.toString()
  const cleanHash = stripSearchDialogHash(window.location.hash)
  const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${cleanHash}`
  window.history.replaceState(null, '', nextUrl)
  // Issue #945: replaceState does not fire `popstate`, so notify listeners
  // (e.g. route metadata updates in main.tsx) via a custom event.
  window.dispatchEvent(new CustomEvent('routechange', { detail: { page } }))
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<Page>(readPageFromUrl)
  const {
    selectedTransaction,
    setSelectedTransaction,
    detailLoading,
    detailError,
    fetchTransactionDetail,
    fetchTransactions,
    filters,
    transactions,
    total,
  } = useTransactionStore()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleOffline = () => {
      setIsOffline(true)
      useToastStore.getState().error('Network connection lost. Check your internet connection.')
    }
    const handleOnline = () => {
      setIsOffline(false)
      useToastStore.getState().info('Network connection restored.')
    }
    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [])
  const [fullPageTransaction, setFullPageTransaction] = useState(false)
  const canManageNotifications = canAccess('notification-settings')
  const performanceEnabled = useFeatureFlagStore((state) => state.isEnabled('performance-alerts'))
  const handleSessionExpired = useCallback(() => {
    setDrawerOpen(false)
    setSelectedTransaction(null)
  }, [setSelectedTransaction])
  const { showWarning, secondsRemaining, extendSession, signOut } =
    useSessionExpiration(handleSessionExpired)

  // Issue #717: track the in-flight detail request so it can be cancelled
  const detailAbortRef = useRef<AbortController | null>(null)
  const detailTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearDetailRequest = () => {
    if (detailTimeoutRef.current) {
      clearTimeout(detailTimeoutRef.current)
      detailTimeoutRef.current = null
    }
    detailAbortRef.current = null
  }

  const cancelDetailRequest = () => {
    if (detailAbortRef.current) {
      detailAbortRef.current.abort()
    }
    clearDetailRequest()
  }

  // Portal-wide page search — Issue #695
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const availableRoutes = useMemo(
    () =>
      PORTAL_ROUTES.filter((route) => {
        if (route.page === 'settings') return canManageNotifications
        if (route.page === 'performance') return performanceEnabled
        return true
      }),
    [canManageNotifications, performanceEnabled],
  )

  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return availableRoutes
    return availableRoutes.filter((route) => {
      const haystack = [route.label, route.category, ...route.keywords].join(' ').toLowerCase()
      return haystack.includes(query)
    })
  }, [availableRoutes, searchQuery])

  const groupedResults = useMemo(() => {
    const groups = new Map<string, PortalRoute[]>()
    for (const route of searchResults) {
      const list = groups.get(route.category) ?? []
      list.push(route)
      groups.set(route.category, list)
    }
    return Array.from(groups.entries())
  }, [searchResults])

  const closeSearch = useCallback(() => {
    setSearchOpen(false)
    setSearchQuery('')
    setActiveIndex(0)
    if (typeof window !== 'undefined' && stripSearchDialogHash(window.location.hash) !== window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    }
  }, [])

  const navigateToRoute = useCallback(
    (route: PortalRoute) => {
      setCurrentPage(route.page)
      closeSearch()
    },
    [closeSearch],
  )

  // Global keyboard shortcut to open search (Cmd/Ctrl+K)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Focus the input when the dialog opens
  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus()
    }
  }, [searchOpen])

  // Keep the active index within bounds as results change
  useEffect(() => {
    setActiveIndex((index) => (index >= searchResults.length ? 0 : index))
  }, [searchResults.length])

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeSearch()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (searchResults.length ? (index + 1) % searchResults.length : 0))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) =>
        searchResults.length ? (index - 1 + searchResults.length) % searchResults.length : 0,
      )
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const route = searchResults[activeIndex]
      if (route) navigateToRoute(route)
    }
  }

  // Initialize transactions on mount
  useEffect(() => {
    fetchTransactions(filters)
  }, [])

  // Keep the selected tab in the URL so it can be bookmarked/shared
  useEffect(() => {
    writePageToUrl(currentPage)
  }, [currentPage])

  const handleRowClick = (tx: Transaction) => {
    // Cancel any previous in-flight request before starting a new one
    cancelDetailRequest()

    const controller = new AbortController()
    detailAbortRef.current = controller
    detailTimeoutRef.current = setTimeout(() => {
      controller.abort()
    }, REQUEST_TIMEOUT_MS)

    setSelectedTransaction(tx)
    setFullPageTransaction(false)
    setDrawerOpen(true)
    void fetchTransactionDetail(tx.id, { signal: controller.signal }).finally(() => {
      clearDetailRequest()
    })
  }

  const handleCancelRequest = () => {
    cancelDetailRequest()
  }

  const handleDrawerClose = () => {
    cancelDetailRequest()
    setDrawerOpen(false)
    setFullPageTransaction(false)
    setTimeout(() => setSelectedTransaction(null), 300)
  }

  const handleMerged = (result: TransactionMergeResult) => {
    setSelectedTransaction(result.transaction)
    void fetchTransactions(filters)
  }

  return (
    <div className="app">
      <RenderProfiler id="ToastNotifications">
        <ToastNotifications />
      </RenderProfiler>

      {isOffline && (
        <div className="network-offline-banner" role="alert" aria-live="assertive">
          You are currently offline. Live transaction updates and API actions may fail until connectivity is restored.
        </div>
      )}

      <header className="app-header">
        <div className="header-content">
          <h1 className="app-title">ProxyPay Dashboard</h1>
          <button
            type="button"
            className="search-trigger"
            onClick={() => setSearchOpen(true)}
            aria-label="Search pages"
          >
            Search pages… <kbd>⌘K</kbd>
          </button>
          <NotificationCenter />
          <nav className="nav-tabs">
            <button
              className={`nav-tab ${currentPage === 'transactions' ? 'active' : ''}`}
              onClick={() => setCurrentPage('transactions')}
            >
              Transactions
            </button>
            {canManageNotifications && (
              <button
                className={`nav-tab ${currentPage === 'settings' ? 'active' : ''}`}
                onClick={() => setCurrentPage('settings')}
              >
                Notification Settings
              </button>
            )}
            <button
              className={`nav-tab ${currentPage === 'reconciliation' ? 'active' : ''}`}
              onClick={() => setCurrentPage('reconciliation')}
            >
              Reconciliation
            </button>
            {performanceEnabled && (
              <button
                className={`nav-tab ${currentPage === 'performance' ? 'active' : ''}`}
                onClick={() => setCurrentPage('performance')}
              >
                Performance
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* Portal-wide page search dialog — Issue #695 */}
      {searchOpen && (
        <div className="search-overlay" onClick={closeSearch}>
          <div
            className="search-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Search pages"
            onClick={(event) => event.stopPropagation()}
          >
            <input
              ref={searchInputRef}
              className="search-input"
              type="text"
              placeholder="Search guides, dashboards, and settings…"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value)
                setActiveIndex(0)
              }}
              onKeyDown={handleSearchKeyDown}
              aria-label="Search pages"
            />
            <div className="search-results" role="listbox" aria-label="Search results">
              {groupedResults.length === 0 ? (
                <p className="search-empty">No pages match “{searchQuery}”.</p>
              ) : (
                groupedResults.map(([category, routes]) => (
                  <div key={category} className="search-group">
                    <div className="search-group-title">{category}</div>
                    {routes.map((route) => {
                      const index = searchResults.indexOf(route)
                      return (
                        <button
                          key={route.id}
                          type="button"
                          role="option"
                          aria-selected={index === activeIndex}
                          className={`search-result ${index === activeIndex ? 'active' : ''}`}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => navigateToRoute(route)}
                        >
                          {route.label}
                        </button>
                      )
                    })}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="app-main">
        <RenderProfiler id="Dashboard main">
          {currentPage === 'transactions' ? (
            <div className="transactions-page">
              <div className="page-header">
                <h2>Transaction History</h2>
                <RenderProfiler id="ExportButton">
                  <ExportButton />
                </RenderProfiler>
              </div>
              <RenderProfiler id="TransactionsTable">
                <TransactionsTable onRowClick={handleRowClick} loadOnMount={false} />
              </RenderProfiler>
              <PaginationControls
                currentPage={Math.floor((filters.offset ?? 0) / (filters.limit ?? 50)) + 1}
                totalPages={Math.max(1, Math.ceil(total / (filters.limit ?? 50)))}
                onPageChange={(page) =>
                  void fetchTransactions({
                    ...filters,
                    offset: (page - 1) * (filters.limit ?? 50),
                  })
                }
              />
              <RenderProfiler id="DuplicateReview">
                <DuplicateReview transactions={transactions} onMerged={handleMerged} />
              </RenderProfiler>
            </div>
          ) : currentPage === 'reconciliation' ? (
            <div className="reconciliation-page">
              <RenderProfiler id="ReconciliationTab">
                <ReconciliationTab />
              </RenderProfiler>
            </div>
          ) : currentPage === 'performance' && performanceEnabled ? (
            <div className="performance-page">
              <RenderProfiler id="PerformanceDashboard">
                <PerformanceDashboard />
              </RenderProfiler>
            </div>
          ) : currentPage === 'settings' && canManageNotifications ? (
            <div className="settings-page">
              <NotificationSettings />
            </div>
          ) : null}
        </RenderProfiler>
      </main>

      {/* Transaction Detail Drawer */}
      <TransactionDrawer
        transaction={selectedTransaction}
        isOpen={drawerOpen}
        loading={detailLoading}
        error={detailError}
        onClose={handleDrawerClose}
        onCancel={handleCancelRequest}
        fullPage={fullPageTransaction}
        onOpenFullPage={() => setFullPageTransaction(true)}
      />
      {showWarning && (
        <SessionExpirationDialog
          secondsRemaining={secondsRemaining}
          onExtend={() => void extendSession()}
          onSignOut={signOut}
        />
      )}
      {import.meta.env.DEV && <ComponentRenderDebugPanel />}
    </div>
  )
}

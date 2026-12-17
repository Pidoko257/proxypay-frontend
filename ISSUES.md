remo# ProxyPay Frontend - Issue Registry

**Race condition in transaction detail fetch** - Multiple simultaneous detail requests can cause state inconsistency when different responses arrive out of order. *Proposed Fix: Implement request deduplication with AbortController-based cancellation of previous requests before starting new ones. Store the latest request promise and only process the response if it matches the current active request ID.*

**Missing abort signal cleanup in error states** - `detailAbortRef` not cleared when fetch errors occur, causing memory leaks. *Proposed Fix: Wrap the abort signal cleanup in a try-finally block in the fetch error handler. Ensure clearDetailRequest() is called in all error paths and finally blocks.*

**Session state not synced with localStorage changes** - Opening the app in multiple tabs can result in desynchronized auth state. *Proposed Fix: Implement a 'storage' event listener that updates session state when localStorage changes in other tabs. Use useEffect to listen for storage events and sync the session state.*

**Duplicate detection state can become stale** - When transactions are marked as duplicates, cached results aren't invalidated. *Proposed Fix: Add an invalidation method to the duplicate detection store that clears the cache when duplicates are marked. Call this after merge/mark operations complete.*

**Feature flag state changes not reflected in UI immediately** - Components don't re-render when feature flags toggle. *Proposed Fix: Make featureFlagStore properly subscribe to flag changes. Add a subscription mechanism and trigger re-renders via React state updates when flags change.*

**Toast notification store can accumulate expired toasts indefinitely** - No cleanup mechanism for old notifications. *Proposed Fix: Add timestamp tracking to toasts and implement an auto-cleanup mechanism that removes notifications older than a TTL (e.g., 10 seconds). Use setInterval to periodically remove expired toasts.*

**Filter state not persisted across page reloads** - Date range, status, and provider filters reset on refresh. *Proposed Fix: Serialize filter state to sessionStorage before page unload. On mount, check sessionStorage and restore filters if present. Use useEffect with beforeunload listener.*

**Notification settings not synchronized across browser tabs** - Changes in one tab don't appear in others. *Proposed Fix: Implement localStorage-based pub/sub for notification settings. Use storage event listener to detect changes from other tabs and update the notification store accordingly.*

**Preview hover state persists after component unmount** - Can cause "ghost" previews in adjacent components. *Proposed Fix: Clear preview state in useEffect cleanup function when component unmounts. Add return cleanup handler that resets preview state.*

**Selected transaction state orphaned when drawer closes** - Setting to null with 300ms delay causes race with new selection. *Proposed Fix: Use a cleanup ID or flag to prevent state updates after unmount. Wrap the setTimeout callback in a check that validates the drawer is still open before updating state.*

**Export schedule state can get out of sync with backend** - Scheduled exports not properly validated when retrieved. *Proposed Fix: Add a validation step when loading scheduled exports from backend. Check that all required fields exist and match expected schema using Zod or similar.*

**Reconciliation store accumulates unmerged changes** - No cleanup for pending changes if navigation occurs. *Proposed Fix: Clear reconciliation state on navigation. Use useEffect to listen for route changes and reset the store when leaving the reconciliation page.*

**Performance metrics stored in state without bounds** - Memory grows indefinitely as more metrics are recorded. *Proposed Fix: Implement a fixed-size circular buffer for metrics with a maximum capacity (e.g., last 1000 metrics). Remove oldest metrics when buffer reaches capacity.*

**Feature flag evaluations cached globally without invalidation** - Changes to backend flags not reflected until restart. *Proposed Fix: Add a flag refresh mechanism that re-fetches flags from the backend at regular intervals. Provide manual refresh button in feature flag settings.*

**Search dialog state leaks into URL hash** - Closing search doesn't remove search-related navigation state. *Proposed Fix: Manage search state separately from URL state. Clear URL parameters when closing search, only persist to URL if search results are bookmarkable.*

**No request deduplication for identical API calls** - Rapid filter changes trigger multiple identical requests. *Proposed Fix: Implement request deduplication using a Map of pending requests keyed by request signature. Return cached promise if request already in-flight.*

**API error responses don't include proper error codes for client handling** - Can't distinguish between retry-able and permanent errors. *Proposed Fix: Create error classification utility that maps HTTP status codes and response error types to retry policies. Use this in API interceptor to handle retryable vs permanent errors differently.*

**Request timeout hardcoded to global value without context** - Detail requests timeout same as list requests despite different expected durations. *Proposed Fix: Create timeout config object with different timeouts for different request types. Pass appropriate timeout to each API call.*

**No exponential backoff for failed API requests** - Retry mechanism doesn't implement backoff, causing thundering herd on backend. *Proposed Fix: Implement exponential backoff retry logic with jitter. Use formula: delay = baseDelay * (2 ^ attemptNumber) + random(0, jitter).*

**Missing network error detection and notification** - Offline mode not distinguished from API errors. *Proposed Fix: Check navigator.onLine and add online/offline event listeners. Show distinct "offline" notification when network is unavailable.*

**Partial response handling missing for transaction list** - If API returns incomplete data, no graceful degradation occurs. *Proposed Fix: Add validation to check if response meets minimum required fields. Fall back to stale data or show warning if response is incomplete.*

**API base URL not validated on initialization** - Invalid or malformed URLs cause cryptic errors downstream. *Proposed Fix: Add URL validation in API initialization. Use URL constructor in try-catch to validate URL format before storing.*

**Authorization header sent on all requests including redirects** - Token leaked to third-party domains if redirected. *Proposed Fix: Modify HTTP interceptor to only include auth header for requests to same origin. Remove auth header before allowing cross-origin redirects.*

**No correlation ID propagation for request tracing** - Impossible to trace related requests in logs. *Proposed Fix: Generate unique correlation ID per user session. Add X-Correlation-ID header to all requests. Log correlation ID with every request/response.*

**CSV export doesn't retry on network failure** - Long-running exports fail completely with no resume capability. *Proposed Fix: Implement chunked export with retry per chunk. Store completed chunks in IndexedDB and resume from last completed chunk on retry.*

**API interceptor doesn't handle response mutation** - Modifying response in one place affects all subscribers. *Proposed Fix: Clone response data in interceptor before returning. Use structuredClone() or JSON parse/stringify to create deep copy.*

**Missing request queue management during concurrent operations** - Browser resource exhaustion with multiple large file operations. *Proposed Fix: Implement request queue with configurable concurrency limit. Use Promise queue pattern to limit concurrent requests to 3-5.*

**API client not validated against schema on initialization** - Type mismatches discovered at runtime only. *Proposed Fix: Add Zod schema validation to API client. Validate responses against schema and throw typed errors if validation fails.*

**Date filtering sends unvalidated date strings to API** - Invalid date formats can cause unexpected server behavior. *Proposed Fix: Parse dates on client and send ISO-8601 formatted strings. Validate date strings before sending with regex or Date parser.*

**Status filter values not validated against enum** - Typos in status filter silently produce empty results. *Proposed Fix: Create VALID_STATUSES constant and validate filter values against it. Show error if invalid status provided.*

**TransactionsTable rerenders entire table on single row hover** - No memoization of row components. *Proposed Fix: Wrap row component in React.memo() and memoize onClick handlers with useCallback. Extract row to separate component for independent rendering.*

**Virtual scrolling position lost on data updates** - Scroll jumps to top when transactions update. *Proposed Fix: Preserve scroll position by storing it in a ref before update and restoring it via TableVirtuoso API after update.*

**Missing debounce on transaction search input** - Search executed on every keystroke, not optimized. *Proposed Fix: Add useCallback with debounce using useDeferredValue or lodash debounce. Delay search API call by 300ms.*

**Date range picker rerenders calendar on every prop change** - Calendar grid recalculated unnecessarily. *Proposed Fix: Memoize calendar grid calculation. Use useMemo with dependencies [month, year] to cache grid structure.*

**Large CSV files load entirely into memory before processing** - Can crash browser with multi-MB files. *Proposed Fix: Implement streaming CSV parser using ReadableStream. Process file in chunks rather than loading entire file.*

**No pagination for duplicate detection results** - Comparing thousands of duplicates causes UI freeze. *Proposed Fix: Add pagination to duplicate detection component. Show results in batches of 50-100 and load more on demand.*

**Performance metrics recorded on every render** - Continuous re-recording of metrics in performance dashboard. *Proposed Fix: Move metrics recording outside render function. Use useEffect callback to record metrics only once per time interval.*

**Image screenshots not lazy-loaded in transaction details** - All images loaded immediately even if off-screen. *Proposed Fix: Use IntersectionObserver to lazy-load images. Only set src when image enters viewport.*

**Search results computation not memoized properly** - Filtering search results triggers full recomputation. *Proposed Fix: Wrap search filtering in useMemo with [searchQuery, availableRoutes] dependencies. Only recompute when inputs change.*

**Sorting algorithm runs on entire dataset without pagination** - Sorting 10k transactions causes UI lock. *Proposed Fix: Sort within current page only, not entire dataset. For multi-page sort, implement efficient sorting that respects pagination bounds.*

**Date string parsing happens in render, not memoized** - Timestamps parsed multiple times per render cycle. *Proposed Fix: Create parseTimestamp utility and memoize results. Use useMemo or extract to service layer with caching.*

**No request batching for related API calls** - Loading transaction details makes separate calls for each related entity. *Proposed Fix: Create batch API endpoint or implement client-side batching. Use Promise.all to load related data in parallel, not sequentially.*

**Charts in performance dashboard don't virtualize** - Rendering 10k data points causes dropdown jank. *Proposed Fix: Implement virtual rendering for chart data. Use react-virtualized or similar to render only visible data points.*

**Notification updates trigger full table re-sort** - Status change on one transaction re-sorts entire table. *Proposed Fix: Update row in-place without full re-sort. Use key prop on rows to maintain identity during updates.*

**CSS-in-JS not optimized for large component trees** - Style sheet grows exponentially with feature additions. *Proposed Fix: Extract inline styles to CSS modules. Use BEM naming and reduce CSS-in-JS usage for performance.*

**Transaction ID not validated before API requests** - Invalid IDs cause 500 errors instead of client-side validation. *Proposed Fix: Add validation function for transaction IDs (UUID format, non-empty, etc.). Check before making API requests.*

**Amount field can store negative values through backend bug** - Display shows negative amounts incorrectly. *Proposed Fix: Add Math.abs() to amount display in components. Add validation and warning UI when negative amounts detected.*

**Duplicate detection fingerprint calculation inconsistent** - Same transactions matched differently on different runs. *Proposed Fix: Document fingerprint algorithm and add unit tests. Use deterministic hashing (consistent field ordering, normalization).*

**Fee breakdown doesn't sum to total fee** - Rounding errors in fee calculations. *Proposed Fix: Store fees as integers (cents) instead of floats. Implement rounding rules consistently and validate sum before display.*

**Timestamp normalization doesn't handle DST transitions** - Date range filter fails during DST changes. *Proposed Fix: Use date-fns or similar library for DST-aware date handling. Convert all dates to UTC before comparison.*

**Provider field accepts arbitrary strings** - Invalid providers silently filtered out. *Proposed Fix: Create VALID_PROVIDERS constant and validate provider before filtering. Throw error if invalid provider provided.*

**Status enum not enforced in TypeScript** - Runtime values don't match declared enum. *Proposed Fix: Enable noImplicitAny in TypeScript. Use as const for status values and validate at runtime with Zod.*

**Transaction merge doesn't validate canonical ID ownership** - Can merge transactions from different users. *Proposed Fix: Check user_id of transactions before allowing merge. Add server-side validation and return error if users don't match.*

**Audit trail entries can have duplicate timestamps** - Millisecond collisions not handled. *Proposed Fix: Add sequence number to audit trail entries. Use timestamp + sequence as unique key.*

**Mobile money reference field sometimes null, sometimes empty string** - Inconsistent null checking required. *Proposed Fix: Normalize empty strings to null in API client. Create helper function for consistent handling.*

**Exchange rate not stored in transaction record** - Recalculating historical rates gives wrong values. *Proposed Fix: Store exchange_rate field with transaction record at time of transaction. Use for display and calculations.*

**Failure reason field can exceed display width** - Long error messages break layout. *Proposed Fix: Truncate long messages with ellipsis. Add title attribute for tooltip or modal to show full message.*

**Settlement date can be before transaction date** - No validation of temporal ordering. *Proposed Fix: Add validation that settlement_date >= transaction_date. Show error or warning if violated.*

**CSV export reorders columns inconsistently** - Each export has different column order. *Proposed Fix: Create EXPORT_COLUMNS constant that defines column order. Use always in same order when generating CSV.*

**Duplicate group confidence score not normalized** - Values between 0-100 mixed with 0-1 ratios. *Proposed Fix: Create normalizeConfidence(value) function that always returns 0-1. Apply consistently in display and logic.*

**Transaction drawer can be opened twice simultaneously** - Multiple click handlers both set open state. *Proposed Fix: Add guard to setDrawerOpen that checks current state before updating. Use setState callback or ref to prevent duplicate opens.*

**Modal backdrop click doesn't close modal on first try** - Event propagation bug requires double-click. *Proposed Fix: Add event.stopPropagation() to modal content. Remove propagation that bubbles click to backdrop handler.*

**Search dialog doesn't trap keyboard focus** - Tab key escapes dialog to background page. *Proposed Fix: Use FocusTrap component or add manual focus management. Trap Tab key within dialog, loop focus to first element.*

**Notification badge doesn't clear when clicked** - Shows notification count even after viewing all. *Proposed Fix: Mark all notifications as read when notification center clicked. Clear badge only after markAsRead succeeds.*

**Status timeline doesn't show cursor hover on SVG** - Looks unclickable even though interactive. *Proposed Fix: Add cursor: pointer CSS to SVG elements. Add :hover styling to indicate interactivity.*

**Export button tooltip doesn't dismiss on click** - Tooltip persists after action completes. *Proposed Fix: Close tooltip in onSuccess callback. Use ref to access tooltip and call hide() method.*

**Date picker calendar doesn't scroll with keyboard** - Arrow keys don't navigate when list is long. *Proposed Fix: Handle arrow key events in calendar component. Implement keyboard navigation for calendar grid.*

**Transaction search highlighting doesn't work for special characters** - Regex meta characters break highlighting. *Proposed Fix: Escape regex special characters before creating regex. Use escapeRegExp utility function.*

**Skeleton loading state has wrong proportions** - Skeleton doesn't match actual content height. *Proposed Fix: Create skeleton with exact same dimensions as actual content. Use same line count and text length as content.*

**Reconciliation tab doesn't show loading indicator** - User thinks data hasn't loaded. *Proposed Fix: Add loading state to reconciliation tab. Show spinner while data fetching.*

**Error boundary doesn't catch async errors** - Errors in promises bubble up unhandled. *Proposed Fix: Convert async errors to synchronous state errors. Use error boundary wrapper around async operations.*

**TransactionDrawer content shifts on scrollbar appearance** - Layout thrash when detailed content loads. *Proposed Fix: Reserve space for scrollbar using CSS. Set width to 'calc(100% - 17px)' to account for scrollbar.*

**Performance dashboard doesn't respond to window resize** - Charts stay same size after resize. *Proposed Fix: Add window resize event listener with debounce. Trigger chart redraw in ResizeObserver callback.*

**Multi-select dropdown closes when clicking checkboxes** - UX requires reopening dropdown each time. *Proposed Fix: Add event.stopPropagation() to checkbox click handler. Prevent click from bubbling to dropdown close handler.*

**Toast notification position wrong on mobile** - Toasts appear off-screen with safe area insets ignored. *Proposed Fix: Add CSS environment variables for safe area insets. Use env(safe-area-inset-*) for positioning.*

**Hover preview follows mouse too slowly** - Lag between cursor and preview position. *Proposed Fix: Use requestAnimationFrame for smooth mouse tracking. Update preview position with 60fps refresh rate.*

**Status color indicators not color-blind friendly** - Red/green alone used to distinguish statuses. *Proposed Fix: Add patterns or icons in addition to colors. Use accessible color palette (e.g., from WCAG).*

**Provider filter dropdown doesn't show selected count** - User unsure how many filters applied. *Proposed Fix: Add badge showing count of selected providers. Display "3 selected" next to filter button.*

**Date range presets don't update when clicking same preset twice** - No "clear" or "reset" action. *Proposed Fix: Add "Clear date range" option. Add button to clear all filters.*

**Pagination controls hidden when results fit one page** - Page number not visible for consistency. *Proposed Fix: Always show pagination controls even with single page. Show "1 of 1" for consistency.*

**Date input format not validated against locale** - User enters DD/MM/YYYY but parser expects MM/DD/YYYY. *Proposed Fix: Use locale-aware date input. Use Intl API or date-fns for locale detection and format validation.*

**API environment settings form doesn't validate URL format** - Invalid URLs accepted without error. *Proposed Fix: Add URL validation using URL constructor. Show error message if URL is invalid.*

**Feature flag settings form allows empty flag names** - Submits with invalid data to backend. *Proposed Fix: Add required validation to flag name input. Disable submit button if form invalid.*

**Transaction search input accepts regex without escaping** - Untrusted user input breaks search. *Proposed Fix: Escape search input before using in regex. Use escapeRegExp utility or use string.includes() instead of regex.*

**Number inputs allow negative values not caught by UI** - Backend rejects, but no client feedback. *Proposed Fix: Add min="0" attribute to number inputs. Show validation error if negative value entered.*

**Filter form doesn't show which filters are active** - User unsure of current filter state. *Proposed Fix: Highlight active filter sections. Show active filters as chips or summary.*

**Export filename doesn't include date** - Multiple exports create naming conflicts. *Proposed Fix: Add date to filename: transactions-YYYY-MM-DD-HHmmss.csv.*

**Notification frequency dropdowns missing "never" option** - Users can't turn off notifications. *Proposed Fix: Add "Never" or "Off" option to notification frequency dropdown.*

**CSV parser doesn't handle quoted fields with commas** - Some records import incorrectly. *Proposed Fix: Use library like papaparse that handles quoted fields correctly. Test with edge cases.*

**Date range end time defaults to 23:59 but start time defaults to 00:00** - Inconsistent behavior. *Proposed Fix: Set both start and end time consistently. Use 00:00 for start and 23:59:59 for end.*

**Empty transaction list not distinguished from loading state** - User thinks data is still loading. *Proposed Fix: Show "No transactions found" message when list is empty after loading completes.*

**API error messages displayed directly to user** - Technical errors leak implementation details. *Proposed Fix: Create error message mapper that converts technical errors to user-friendly messages. Log technical errors server-side.*

**Failed exports don't save partial results** - All-or-nothing behavior loses data on network failure. *Proposed Fix: Save export progress to IndexedDB. Allow resuming export from last checkpoint.*

**Session expiration during transaction detail load** - Request fails mid-flight, error message confusing. *Proposed Fix: Check session validity in error handler. Show specific "Session expired" error message.*

**Duplicate detection errors don't retry automatically** - User must refresh entire page. *Proposed Fix: Add automatic retry with exponential backoff. Show retry button in error message.*

**Missing fallback when localStorage is full** - Feature flags fail silently. *Proposed Fix: Add try-catch around localStorage access. Use sessionStorage or in-memory fallback if localStorage unavailable.*

**Reconciliation report generation timeout not handled** - Browser tab becomes unresponsive. *Proposed Fix: Add timeout to report generation. Show cancellation option and progress indicator.*

**Merge conflict not explained when duplicate marking fails** - User gets generic error. *Proposed Fix: Check merge error type and show specific error message (e.g., "Cannot merge already merged transaction").*

**Screenshot capture fails for transactions with special characters in reference** - Export fails silently. *Proposed Fix: Sanitize filename before screenshot. Use encodeURIComponent for special characters.*

**Print function doesn't handle extremely long transaction details** - Content overflows page. *Proposed Fix: Implement pagination for print. Split long content across multiple pages with headers/footers.*

**Authorization token not cleared from memory on logout** - Token remains in JavaScript objects. *Proposed Fix: Explicitly delete token from all storage. Use secure flag on cookies, clear sessionStorage.*

**API responses not sanitized before rendering in modals** - XSS vulnerability in transaction details display. *Proposed Fix: Use textContent instead of innerHTML. Sanitize with DOMPurify if HTML rendering needed.*

**CSV export includes sensitive audit trail unfiltered** - Exports contain data user may not intend to share. *Proposed Fix: Filter audit trail to exclude sensitive fields. Add option to include/exclude audit trail.*

**Feature flags define access control but not enforced consistently** - Some operations check flags, others bypass. *Proposed Fix: Create centralized canAccess() function. Use consistently in all protected operations.*

**Session storage cleared but localStorage auth tokens not** - Switching to private mode leaves auth tokens behind. *Proposed Fix: Clear both localStorage and sessionStorage on logout. Store tokens in memory when possible, not localStorage.*

**Report generation doesn't validate user has access to transactions** - User could request reports for other users' data. *Proposed Fix: Validate user_id on backend before generating report. Check authorization on client and server.*

**Export filename could include path traversal characters** - File downloads could access unintended locations. *Proposed Fix: Sanitize filename using path.basename or regex to remove slashes and special chars.*

**Console logging includes sensitive transaction data** - Sensitive info appears in browser DevTools. *Proposed Fix: Remove console.log statements in production. Use conditional logging: if (import.meta.env.DEV).*

**Error screenshots include entire page, not cropped to transaction** - Unrelated user data in screenshot. *Proposed Fix: Crop screenshot to transaction element only. Use getBoundingClientRect() to capture specific element.*

**Interceptor log stores full request/response payloads** - Debug logs contain credentials and secrets. *Proposed Fix: Redact sensitive fields from logged payloads. Create redactPayload() utility function.*

**LocalStorage accessible to all pages under same origin** - Sensitive tokens accessible to unrelated apps. *Proposed Fix: Use sessionStorage for auth tokens (cleared on tab close). Consider using httpOnly cookies instead.*

**No CSRF protection on form submissions** - Cross-site requests could trigger actions. *Proposed Fix: Implement CSRF token in forms. Add X-CSRF-Token header to all state-changing requests.*

**API base URL can be overridden via URL parameter** - Potential for API spoofing. *Proposed Fix: Hardcode API base URL in code. Remove ability to override from URL parameters.*

**Duplicate detection leaks transaction IDs** - Fingerprints could reveal non-public transactions. *Proposed Fix: Hash transaction IDs before storing fingerprints. Never return transaction IDs in duplicate group responses without authorization check.*

**Performance metrics include user-identifying information** - Metrics sent without privacy review. *Proposed Fix: Redact user-identifying data from metrics. Send only anonymized performance data.*

**Table headers not marked with <th> scope** - Screen readers can't associate cells with headers. *Proposed Fix: Use <th> tags with scope attribute. Add scope="col" or scope="row" to table headers.*

**Color-coded status indicators not labeled** - Color blind users can't distinguish statuses. *Proposed Fix: Add text labels next to colors. Use patterns in addition to colors (e.g., striped for pending).*

**Modal backdrop not announced to screen readers** - Screen reader doesn't indicate modal context. *Proposed Fix: Add role="dialog" aria-modal="true" to modal. Add aria-labelledby with modal title.*

**Pagination controls lack aria-label** - Screen readers announce "Previous" without page context. *Proposed Fix: Add aria-label="Previous page" to pagination buttons. Include current page and total pages.*

**Transaction row expand button missing aria-expanded** - State change not announced. *Proposed Fix: Add aria-expanded attribute to expand button. Update when state changes.*

**Search results not announced when list updates** - Screen reader users don't know results changed. *Proposed Fix: Use aria-live="polite" region for search results. Announce "X results found".*

**Focus not restored to button after modal closes** - Tab order broken when returning to list. *Proposed Fix: Store reference to trigger button. Restore focus in modal onClose handler.*

**Date picker calendar not keyboard navigable** - Arrow keys don't navigate dates. *Proposed Fix: Add keyboard event handlers for arrow keys. Implement date navigation with arrow keys.*

**Error messages not associated with form fields** - Screen readers can't link errors to inputs. *Proposed Fix: Use aria-describedby to link error message to input. Add aria-invalid="true".*

**Loading skeleton same color as surrounding elements** - No visual distinction for low-vision users. *Proposed Fix: Use high contrast skeleton color. Add animation pulse to indicate loading.*

**Tooltip text not available to keyboard-only users** - Hover tooltips inaccessible without mouse. *Proposed Fix: Use focus-visible for keyboard access. Make tooltips appear on focus as well as hover.*

**Charts missing alt text descriptions** - Screen reader users can't understand performance metrics. *Proposed Fix: Add aria-label describing chart data. Provide data table as alternative representation.*

**Notification count badge not announced** - Screen readers don't indicate pending notifications. *Proposed Fix: Add aria-label="X new notifications" to badge. Update when count changes.*

**Link text "here" and "click here" everywhere** - Lacks context when announced out of order. *Proposed Fix: Use descriptive link text. Replace "click here" with specific action text.*

**Column width controls not keyboard accessible** - Resizing columns requires mouse. *Proposed Fix: Add keyboard shortcuts for resizing. Allow column width adjustment via keyboard.*

**LocalStorage quota exceeded silently in Safari private mode** - Feature silently disabled. *Proposed Fix: Check for quota exceeded error in try-catch. Show error message to user if quota exceeded.*

**CSS Grid layout breaks in Firefox on certain screen sizes** - Grid cells misaligned. *Proposed Fix: Test grid layout in Firefox. Add vendor prefixes or use fallback layout if needed.*

**Date parsing uses `Date.parse()` with inconsistent results across browsers** - Different dates in Chrome vs Firefox. *Proposed Fix: Use date-fns or Intl for date parsing. Avoid Date.parse() for consistent cross-browser behavior.*

**Request timeout using setTimeout with no cancellation** - Leaks timers in some browsers. *Proposed Fix: Store timeout ID and clear in cleanup function. Use AbortSignal for request cancellation.*

**Clipboard API not available in older browsers** - Copy-to-clipboard button broken in IE11. *Proposed Fix: Check for Clipboard API support. Provide fallback using document.execCommand.*

**Virtual scrolling doesn't work in mobile Safari** - Performance degradation on iOS. *Proposed Fix: Disable virtual scrolling on iOS Safari. Use native scrolling instead.*

**CSS custom properties not supported in emails** - Styled exports render unstyled. *Proposed Fix: Inline CSS styles in email exports. Use inline style attributes instead of CSS variables.*

**Flexbox gap property unsupported in older browsers** - Layout breaks in IE11. *Proposed Fix: Use margin as fallback for gap. Detect browser and use margin-based layout for older browsers.*

**IndexedDB quota exceeded error not caught** - Cache bloats and app becomes unstable. *Proposed Fix: Catch QuotaExceededError in IndexedDB operations. Clear old cache entries before retrying.*

**WebGL performance monitoring unavailable** - Performance metrics incomplete on some systems. *Proposed Fix: Gracefully handle missing WebGL support. Fall back to canvas performance monitoring.*

**Date picker calendar doesn't fit mobile viewport** - Calendar extends below screen. *Proposed Fix: Implement mobile-optimized date picker. Use native input type="date" on mobile.*

**Touch scroll hijacked by table virtualization** - Scrolling unresponsive on mobile. *Proposed Fix: Disable virtualization on touch devices. Use native scrolling on mobile.*

**Hover previews don't work on touch devices** - Desktop-only feature with no mobile equivalent. *Proposed Fix: Implement tap-to-preview for touch. Show preview in modal instead of hover.*

**Font size too small on mobile** - Requires zoom to read most content. *Proposed Fix: Use responsive font sizes with media queries. Increase base font size on mobile devices.*

**Export button tooltip overlaps search button** - Tooltips clash on small screens. *Proposed Fix: Position tooltips dynamically. Use Popper.js or similar for smart tooltip positioning.*

**Multi-select dropdown closes on first item tap** - Touch events close menu unexpectedly. *Proposed Fix: Prevent click-outside from closing on item selection. Use stopPropagation on touch events.*

**Date input uses desktop calendar picker on mobile** - Should use native date input. *Proposed Fix: Detect mobile browser and use native input type="date". Provide custom picker as fallback.*

**Virtual table header not sticky on mobile** - Headers scroll out of view. *Proposed Fix: Use position: sticky on table header. Add scroll sync to keep header visible.*

**Bottom sheet doesn't appear on mobile** - Modal appears off-screen. *Proposed Fix: Use bottom sheet component that respects viewport. Test on actual mobile devices.*

**Touch targets smaller than 44x44 pixels** - Difficult to tap on mobile. *Proposed Fix: Increase touch target size to 44x44 minimum. Use padding to increase clickable area.*

**Unit tests don't cover error handling paths** - Errors found in production testing. *Proposed Fix: Add error scenario tests. Use mock to simulate API errors and test error handling.*

**Integration tests timeout inconsistently** - Flaky tests fail occasionally. *Proposed Fix: Increase test timeout. Add retry logic for flaky async operations.*

**Mock API responses don't match real API schema** - Tests pass but production fails. *Proposed Fix: Use Zod or JSON Schema to validate mock responses. Auto-generate mocks from API schema.*

**Test fixtures don't include edge cases** - Null values, empty strings not tested. *Proposed Fix: Create test fixtures for edge cases. Add null, empty string, boundary value tests.*

**Snapshot tests too brittle** - Formatting changes break dozens of snapshots. *Proposed Fix: Use specific assertions instead of snapshots. Test specific properties, not full output.*

**No E2E tests for critical flows** - Export and merge workflows untested. *Proposed Fix: Create E2E tests for export and merge flows. Use Playwright or Cypress.*

**Performance tests have no baseline** - Can't detect regressions. *Proposed Fix: Create performance baseline in CI. Compare metrics against baseline and fail if regression detected.*

**Accessibility tests only check for violations** - Don't test actual screen reader experience. *Proposed Fix: Add manual screen reader testing. Create tests with axe-core for automated accessibility checks.*

**Visual regression tests disabled in CI** - Breaking changes deployed undetected. *Proposed Fix: Enable visual regression tests in CI. Use Percy or similar tool.*

**Code coverage target met but critical paths untested** - Coverage metric misleading. *Proposed Fix: Review coverage reports for coverage gaps. Focus on testing critical user paths, not just coverage percentage.*

**Bundle size not checked in CI** - Large dependency changes deployed undetected. *Proposed Fix: Add bundle size check in CI. Fail build if bundle size increases beyond threshold.*

**CSS imports not optimized** - Unused styles shipped to production. *Proposed Fix: Use CSS modules and tree-shaking. Remove unused imports with PurgeCSS or Tailwind purge.*

**JavaScript not minified properly** - Variable names leak internal implementation. *Proposed Fix: Configure minifier (Terser) with proper settings. Enable name mangling in production.*

**Source maps included in production build** - Source code exposed to users. *Proposed Fix: Generate source maps but don't serve them. Host source maps separately for debugging.*

**Environment variables baked into bundle** - Config changes require rebuild. *Proposed Fix: Load config from API or separate config file. Use environment variables only for build-time constants.*

**Lazy loading routes not properly configured** - Main bundle includes all route components. *Proposed Fix: Configure route-based code splitting. Use dynamic imports for route components.*

**Polyfills loaded for all browsers** - Modern browsers load unnecessary code. *Proposed Fix: Implement differential loading. Serve polyfills only to browsers that need them.*

**Missing tree-shaking annotations** - Dead code shipped despite ES modules. *Proposed Fix: Add side effects annotations in package.json. Remove unused exports manually.*

**Image assets not optimized** - Large uncompressed images in bundle. *Proposed Fix: Optimize images with ImageOptim or similar. Use WebP format with JPEG fallback.*

**Font loading blocks rendering** - Page layout thrash from font swap. *Proposed Fix: Use font-display: swap. Preload critical fonts with link rel="preload".*

**Component prop types not documented** - Unclear which props are required. *Proposed Fix: Add JSDoc comments to component props. Use TypeScript interfaces with documentation.*

**API response schema not enforced** - Runtime type errors from backend changes. *Proposed Fix: Use Zod or TypeScript to validate API responses. Fail loudly if validation fails.*

**Feature flag behavior not documented** - Team unsure what each flag controls. *Proposed Fix: Create feature flag documentation. Document flag name, purpose, and when to use.*

**Error codes not documented** - Developers guess meanings. *Proposed Fix: Create error code reference guide. Document each error code and resolution.*

**Keyboard shortcuts not documented anywhere** - Users discover Cmd+K by accident. *Proposed Fix: Add help modal showing keyboard shortcuts. Display shortcut hints in UI.*

**Configuration options not explained** - Settings panel cryptic. *Proposed Fix: Add help text to each setting. Create settings documentation page.*

**Build process documented in one developer's notebook** - Knowledge not shared. *Proposed Fix: Create build documentation in repo. Add README for build process.*

**CSS custom properties not defined in central location** - Theme values scattered. *Proposed Fix: Create theme.css or theme.ts with all custom properties. Import in app root.*

**Service worker caching strategy not documented** - Unclear when cache invalidates. *Proposed Fix: Document caching strategy. Add comments explaining cache-first, network-first, stale-while-revalidate.*

**Test utilities not exported** - Other projects can't reuse test helpers. *Proposed Fix: Create separate testing utility package. Export test helpers and fixtures.*

**Environment variable validation missing** - App starts with missing required vars. *Proposed Fix: Create env validator using Zod. Fail on startup if required vars missing.*

**API base URL not configurable without rebuild** - Different URLs for each environment requires rebuild. *Proposed Fix: Load API URL from window config or API endpoint. Support different URLs per environment.*

**Feature flags hardcoded in multiple places** - Single source of truth not enforced. *Proposed Fix: Create single feature flag store. Import from central store in all places.*

**Vite configuration doesn't match deployment environment** - Works locally but fails on server. *Proposed Fix: Test build in Docker or staging environment. Use same build config for all environments.*

**CSS preprocessor config not shared between dev and build** - Dev and prod styles differ. *Proposed Fix: Extract shared CSS config. Use same config in dev server and build.*

**Mock API data not synced with real API** - Tests pass but production fails. *Proposed Fix: Generate mocks from OpenAPI schema. Use same schema for validation in tests and production.*

**Logger verbosity not configurable per module** - Can't debug specific features. *Proposed Fix: Implement debug flag per module. Use debug package or similar for granular logging.*

**Cache invalidation strategy not configurable** - Cache TTL hardcoded. *Proposed Fix: Create cache config object. Make TTL configurable per cache type.*

**Maximum retry attempts hardcoded** - Can't tune for different environments. *Proposed Fix: Create retry config object. Make max retries configurable per request type.*

**Telemetry endpoint not configurable** - Metrics sent to fixed location always. *Proposed Fix: Load telemetry endpoint from config. Support different endpoints per environment.*

**External library not updated for security patch** - Known vulnerability in dependency. *Proposed Fix: Run npm audit regularly. Update vulnerable dependencies promptly.*

**Breaking change in minor version of dependency** - Upgrading npm causes production issues. *Proposed Fix: Use exact versions in package.json. Test before upgrading dependencies.*

**Peer dependency missing from package.json** - Installing package fails without manual work. *Proposed Fix: Add all peer dependencies to package.json. Document peer requirements.*

**Third-party widget doesn't respect theme** - Report viewer doesn't match app styling. *Proposed Fix: Override widget styles with CSS. Pass theme colors as props to widget.*

**Date formatting library not localized** - Dates always show English month names. *Proposed Fix: Import locale data for date library. Use Intl for locale-aware formatting.*

**Chart library colors hard to distinguish** - Color scheme not accessible. *Proposed Fix: Use accessible color palette. Test with color blindness simulator.*

**Virtual scrolling library doesn't handle item removal** - Deleting items causes UI glitches. *Proposed Fix: Use library that handles dynamic item removal. Test removal scenarios.*

**Icon library doesn't provide TypeScript definitions** - Icons imported incorrectly. *Proposed Fix: Install type definitions package. Create type stubs if necessary.*

**Markdown parser allows arbitrary HTML** - User-entered markdown could contain malicious code. *Proposed Fix: Sanitize HTML output with DOMPurify. Use sanitize-html package.*

**External API documentation outdated** - Documentation doesn't match actual behavior. *Proposed Fix: Check API documentation before using library. Report issues to library maintainers.*

**Date formatting always uses browser locale** - No way to override for consistency across regions. *Proposed Fix: Add locale selector to settings. Allow overriding browser locale for consistency.*

**Numbers formatted with locale-specific separators** - Decimal points differ by region. *Proposed Fix: Normalize number formatting using Intl.NumberFormat. Use consistent format for display.*

**Transaction amounts don't show currency symbol** - User unsure of currency. *Proposed Fix: Add currency symbol to amounts. Use Intl.NumberFormat with currency option.*

**Status enum values not translatable** - Status strings hard-coded in English. *Proposed Fix: Create i18n keys for status values. Use translation function for status display.*

**Error messages not internationalized** - Users in non-English regions see English errors. *Proposed Fix: Extract all error messages to i18n file. Use translation keys instead of English strings.*

**Date range presets hard-coded in English** - "Last 30 days" label not translated. *Proposed Fix: Translate date preset labels. Use i18n for all UI text.*

**Timestamps not timezone-aware** - Times ambiguous without timezone context. *Proposed Fix: Store timezone with timestamp. Display with timezone abbreviation.*

**Sorting behavior differs by locale** - Turkish "i" sorts differently than ASCII "I". *Proposed Fix: Use Intl.Collator for locale-aware sorting. Test with different locales.*

**Phone number format validation assumes US format** - International numbers rejected. *Proposed Fix: Use libphonenumber-js for international format support. Allow different formats per locale.*

**Export format currency symbols hard-coded to USD** - Excel exports always show $. *Proposed Fix: Get currency from transaction. Use correct symbol in export based on transaction currency.*

**HTTP cache headers not set on static assets** - Browser downloads assets on every page load. *Proposed Fix: Add Cache-Control headers to static assets. Use max-age for versioned assets.*

**Service worker aggressively caches everything** - Updates not received by users. *Proposed Fix: Implement cache versioning strategy. Use StaleWhileRevalidate for app shell, NetworkFirst for data.*

**API responses cached without validation headers** - Stale data served after updates. *Proposed Fix: Add ETag or Last-Modified headers. Respect Cache-Control headers from API.*

**LocalStorage cache never expires** - Old data accumulated indefinitely. *Proposed Fix: Add timestamp to cached items. Implement cleanup for items older than TTL.*

**Cache keys include sensitive information** - Multiple sensitive caches stored unencrypted. *Proposed Fix: Hash sensitive data before using as cache key. Don't cache sensitive data in localStorage.*

**Cache eviction policy is FIFO** - Important data evicted before less important data. *Proposed Fix: Use LRU cache implementation. Prioritize frequently used items.*

**Duplicate detection cache not invalidated on transaction merge** - Merged items still appear as duplicates. *Proposed Fix: Clear duplicate cache on merge. Invalidate specific cache entries.*

**Feature flag cache invalidated only on page reload** - Flags don't update until full refresh. *Proposed Fix: Implement cache invalidation API. Call on flag change to refresh immediately.*

**Transaction detail cache doesn't respect HTTP Cache-Control headers** - Browser cache ignored. *Proposed Fix: Check Cache-Control before caching. Respect max-age and other directives.*

**CSS bundle not cached with content hash** - Style changes don't appear in browser until refresh. *Proposed Fix: Use content hash in CSS filename. Invalidate CSS cache when styles change.*

**Console.log statements left in production code** - Sensitive data logged to browser console. *Proposed Fix: Remove console.log statements. Use logger with environment checks.*

**No structured logging** - Logs as plain strings, can't be queried. *Proposed Fix: Use structured logging library (winston, pino). Log as JSON objects.*

**Error stack traces truncated** - Can't trace full error source. *Proposed Fix: Log full stack traces. Use source maps to map to original source.*

**Request/response logging not toggleable** - Can't reduce noise in development. *Proposed Fix: Create logger with verbosity levels. Only log in DEV environment.*

**Performance metrics not persisted** - Historical data lost on page reload. *Proposed Fix: Store metrics in IndexedDB. Load persisted metrics on page load.*

**Debug panel only visible in DEV build** - Can't debug production issues. *Proposed Fix: Add debug flag toggled with keyboard shortcut. Show debug panel in production when enabled.*

**Network requests not logged with timing** - Can't diagnose slow requests. *Proposed Fix: Log request timing (start, end, duration). Add to request logging.*

**Local storage values not inspectable in production** - Can't diagnose state issues. *Proposed Fix: Add debug API to inspect localStorage. Expose via console window object.*

**React DevTools integration incomplete** - Component hierarchy hard to understand. *Proposed Fix: Use React DevTools profiler. Add custom hooks and component names for better debugging.*

**Source maps not available in production** - Stack traces unreadable. *Proposed Fix: Host source maps on separate server. Configure error reporting to fetch source maps.*

**Transaction type allows undefined fields but code assumes defined** - Runtime null reference errors. *Proposed Fix: Enable TypeScript strict mode. Use Required<> utility type for required fields.*

**API response schema doesn't enforce all required fields** - Backend returns subset of expected fields. *Proposed Fix: Use Zod to define schema with required fields. Validate response against schema.*

**Filter state not properly typed** - Type narrowing misses valid values. *Proposed Fix: Create Filter type with discriminated union. Use type guards for narrowing.*

**Generic any types hide real errors** - Widespread use of `any` throughout codebase. *Proposed Fix: Enable noImplicitAny in TypeScript. Replace any with proper types.*

**TypeScript strict mode not enabled** - Loose type checking allows errors. *Proposed Fix: Enable all strict mode options. Fix type errors revealed by strict mode.*

**React prop types not validated against interface** - Props passed without validation. *Proposed Fix: Use TypeScript interfaces for props. Remove PropTypes, use TS only.*

**Hook return types not explicitly declared** - Returned values could be undefined. *Proposed Fix: Explicitly declare return types on custom hooks. Add TypeScript return type annotations.*

**Callback types not generic enough** - Callbacks passed incorrect function types. *Proposed Fix: Use generic callback types. Create utility types for common callbacks.*

**State update functions called with wrong argument types** - Runtime errors from type mismatches. *Proposed Fix: Type state updates properly. Use TypeScript strict mode to catch mismatches.*

**API client methods not typed with generics** - Response types unclear at call sites. *Proposed Fix: Use generic types for API methods. Create typed API client methods.*

**Transaction fetch and filter update race condition** - Results mismatch when both happen simultaneously. *Proposed Fix: Queue filter updates until fetch completes. Use AbortController to cancel pending requests.*

**Detail panel closes while still loading** - User closes drawer mid-request causing orphaned promise. *Proposed Fix: Check if component still mounted before updating state. Use useEffect cleanup.*

**Multiple status updates to same transaction conflict** - Last write wins, previous updates lost. *Proposed Fix: Use optimistic updates with rollback. Queue updates and apply in order.*

**Merge operation doesn't lock records** - Concurrent merges cause inconsistent state. *Proposed Fix: Implement server-side locking during merge. Prevent concurrent merge of same transaction.*

**Export operation interrupted by navigation** - Partial export left in temp storage. *Proposed Fix: Save export state to IndexedDB. Resume export if page reloaded during export.*

**Session refresh races with token expiration** - Token expires while refresh in progress. *Proposed Fix: Queue refresh requests. Prevent concurrent refresh attempts.*

**Notification store updates race with render** - Stale notifications appear after clear. *Proposed Fix: Use atomic state updates. Batch notifications updates to prevent race.*

**Search results flicker on rapid input** - Previous results show briefly before new results appear. *Proposed Fix: Cancel previous search request before starting new one. Use AbortController.*

**Virtual scroll position resets during update** - Scroll position jumps unpredictably. *Proposed Fix: Store and restore scroll position. Use key prop to maintain identity.*

**Window resize throttle function doesn't cancel pending calls** - Multiple resize handlers queued. *Proposed Fix: Cancel pending throttled calls on unmount. Use AbortController for throttle.*

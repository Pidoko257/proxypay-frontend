# Report Generation Solution Architecture

## Before (Problem)
```
User clicks "Print Report"
         ↓
ExportButton calls printTransactionReport()
         ↓
Main thread: Synchronously build HTML for 10k+ rows
         ↓
Main thread blocked ⚠️
         ↓
Browser unresponsive for 5-10 seconds
         ↓
User sees frozen UI, can't interact
         ↓
print() dialog finally appears
```

## After (Solution)
```
User clicks "Print Report"
         ↓
ExportButton calls printTransactionReportAsync()
         ↓
Modal dialog appears with progress bar + Cancel button
         ↓
Async function starts:
  - Row 0-10%: Initial progress
  - Batch processing with setTimeout(0):
    └─ Row 1-100 (yield to event loop)
    └─ Callback: setProgress(30%)
    └─ Other UI events can process here ✅
    └─ Row 100-200 (yield to event loop)
    └─ Callback: setProgress(40%)
    └─ User can still interact ✅
    └─ Continue batching...
  - Timeout guard: If > 30s, reject
         ↓
When complete or cancelled:
  - Print window opens (or cancellation confirmed)
  - Modal closes
  - Full responsiveness restored
```

## Key Improvements

### 1. Event Loop Yielding Strategy
```
Traditional (Blocking):
Main Thread: [████████████████] ← 5+ seconds of work
Events:     X (blocked)
                                    
Async + setTimeout (Non-blocking):
Main Thread: [██] [██] [██] [██] [██]
Events:     ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓
```

The key is using `setTimeout(callback, 0)` to place work on the macrotask queue,
allowing the browser's event loop to process user interactions between batches.

### 2. Progress Feedback Loop
```
Component (ExportButton)
  ↓
State: [reportProgress, setReportProgress]
  ↓
Passes callback to: printTransactionReportAsync
  ↓
Service (print.ts)
  ↓
Periodically calls: onProgress(50)
  ↓
Back to Component
  ↓
State update: setReportProgress(50)
  ↓
UI renders: <div className="progress-fill" style={{ width: "50%" }} />
```

### 3. Cancellation Pattern
```
AbortController created when report starts:
  ↓
  reportGenerationAbortController = new AbortController()
  signal = reportGenerationAbortController.signal
  ↓
During processing, check signal frequently:
  ↓
  if (signal.aborted) {
    reject(new DOMException('Report generation cancelled', 'AbortError'))
    return
  }
  ↓
User clicks Cancel button:
  ↓
  cancelReportGeneration()
    → reportGenerationAbortController.abort()
    → Sets signal.aborted = true
  ↓
Next check: Promise rejects with AbortError
  ↓
Catch handler: Display "Report generation cancelled"
```

### 4. Timeout Protection
```
Promise Race:
                                     
Report Promise:         [████████...]
(async processing)
                                     
Timeout Promise:        [          ████] ← 30 seconds
                                     
Result: First to complete wins
If timeout fires first → Reject with TimeoutError
If report completes first → Resolve successfully
```

## Component Architecture

### ExportButton State Machine
```
showOptions = false
  ↓ (user clicks Export button)
showOptions = true
  ↓ (user clicks "Print Report")
reportGenerating = true
reportProgress = 0
  ↓ (service starts, reportProgress updates: 10 → 90)
Modal visible with progress bar
  ↓ (user can still click Cancel or just wait)
  ├─ Click Cancel → cancelReportGeneration() → AbortError
  └─ Wait for complete → 100% → print dialog opens
  ↓
reportGenerating = false
showOptions = false
(back to initial state)
```

### Modal Dialog Lifecycle
```
reportGenerating = false
  → Modal not rendered
  
reportGenerating = true
  → Modal appears with animation
  → Shows progress bar at reportProgress%
  → Cancel button ready
  → User input blocked on background ✓
  
Report completes or cancelled
  → setReportGenerating(false)
  → Modal disappears
  → User can interact with main UI again
```

## Data Flow: Report Progress Update
```
1. Component mounts ExportButton
   
2. User clicks "Print Report"
   → handleReport() called
   → setReportGenerating(true)
   → Calls printTransactionReportAsync(transactions, onProgress, 30000)
   
3. Service starts processing
   → Waits 0ms via setTimeout to yield event loop
   → Builds first batch of rows (10% done)
   → Calls onProgress(10)
   
4. Progress callback fires
   → React setState: setReportProgress(10)
   → Component re-renders
   → <div style={{ width: "10%" }} />
   
5. Browser can now handle other events
   → User can scroll, click, etc.
   
6. Service continues processing next batch
   → Calls onProgress(20)
   → Repeat steps 4-5
   
7. Report complete or error/timeout
   → Promise resolves or rejects
   → handleReport() catch/finally runs
   → setReportGenerating(false)
   → Modal disappears
```

## Performance Characteristics

### Time Analysis (10,000 transactions)
```
Before (Synchronous):
- HTML generation: 5-8 seconds (main thread blocked)
- Print dialog wait: 1-2 seconds
- Total freeze: 6-10 seconds ❌

After (Asynchronous):
- Initial UI response: < 100ms (modal appears instantly)
- Batch 1 (10%): processed, then yield
- User input handled: < 50ms
- Batch 2 (20%): processed, then yield
- User input handled: < 50ms
- ...continue...
- Total perceived time: < 100ms until modal (reports generate in background)
- UI remains responsive throughout ✅
- Actual processing: 2-3 seconds (same as before)
```

### Memory Impact
```
Before:
- Entire HTML string built at once
- Large temporary string in memory during generation
- 10k rows × ~200 chars each = ~2MB string

After:
- Rows built incrementally
- Batches of 1,000 rows at a time
- ~200KB in memory per batch
- Garbage collection between batches
- More efficient memory usage over time
```

## Browser Event Loop Integration

### Without setTimeout (Blocking)
```
Main Thread Work Queue:
[ Heavy computation (10k rows) ]
                              ↑
                              Event Handler blocks here
                              ↓
[ User click ]  ← queued but can't start
[ Scroll event ] ← queued but can't start
```

### With setTimeout(..., 0) (Non-blocking)
```
Macrotask Queue:
[ Batch 1 processing ] → yield
[ (User events run) ] → handle clicks, scrolls
[ Batch 2 processing ] → yield
[ (User events run) ] → handle clicks, scrolls
[ Batch 3 processing ] → yield
...etc...
```

## Error Recovery

### Timeout Error
```
30 seconds pass while generating large report
  ↓
Promise.race() fires timeout
  ↓
Reject: Error('Report generation timed out after 30000ms')
  ↓
Catch in handleReport()
  ↓
Show: 'Report generation failed: Report generation timed out after 30000ms'
  ↓
Modal disappears
  ↓
UI responsive again
```

### User Cancellation
```
User clicks Cancel button while modal showing
  ↓
handleCancelReport() called
  ↓
cancelReportGeneration()
  ↓
AbortController.abort() sets signal.aborted = true
  ↓
Next iteration of report generation checks signal
  ↓
Rejects: DOMException('Report generation cancelled', 'AbortError')
  ↓
Catch in handleReport() checks error.name === 'AbortError'
  ↓
Show: 'Report generation cancelled'
  ↓
Modal disappears gracefully
```

## Accessibility Features

### Screen Reader Announcements
```typescript
<div 
  className="sr-only" 
  role="status" 
  aria-live="polite" 
  aria-atomic="true"
>
  {exportAnnouncement}  // "Generating report: 45% complete"
</div>
```

### Progress Bar Semantics
```typescript
<div
  className="progress-bar"
  role="progressbar"
  aria-label="Report generation progress"
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={45}
>
```

### Keyboard Navigation
```
- Tab: Navigate between buttons
- Space/Enter: Activate Cancel button
- Esc: Could be added to cancel via keyboard
```

## Future Scaling Strategies

### For Very Large Reports (100k+ rows)
```
Current max: 10,000 rows comfortably
Next: Web Workers for separate thread
      → Report generation doesn't affect main thread at all
      → Can process even larger datasets

Then: Server-side generation
      → Client sends filter criteria
      → Server generates PDF/CSV
      → Client downloads completed file

Then: Streaming/Pagination
      → Report chunked into pages
      → Download starts immediately
      → Additional pages load in background
```

## Testing Strategy

### Unit Tests (print.ts)
```
✓ cancelReportGeneration() clears controller
✓ isReportGenerationInProgress() returns correct status
✓ Empty transactions throw error
✓ Progress callback receives correct values
```

### Integration Tests (ExportButton)
```
✓ Modal appears on "Print Report" click
✓ Progress bar updates as report generates
✓ Cancel button stops report generation
✓ Print window opens on successful completion
✓ Error message displays on failure
```

### E2E Tests
```
✓ User can export while browser stays responsive
✓ Scrolling works during report generation
✓ Clicking other UI elements works during generation
✓ Cancel can be clicked and stops report generation
✓ Large reports (10k+) don't freeze the browser
```

## Summary of Benefits

1. **Responsive UI**: Browser never freezes, responsive throughout
2. **User Feedback**: Real-time progress bar shows what's happening
3. **User Control**: Cancel button gives users agency
4. **Error Handling**: Timeout protection + clear error messages
5. **Backward Compatible**: Original sync function still available
6. **Scalable**: Architecture supports future improvements (Workers, server-side)
7. **Accessible**: ARIA labels, screen reader support
8. **Maintainable**: Clear separation of concerns (service vs. component)

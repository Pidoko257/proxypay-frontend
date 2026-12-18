# Quick Reference: User Authorization Fix

## The Problem
```
User Alice requests: /api/reports/bob-user-id
Backend doesn't check if Alice owns the data → ❌ Unauthorized access granted
```

## The Solution
```
User Alice requests: /api/reports/bob-user-id
1. Frontend validates user ID format
2. Backend verifies Alice is authenticated
3. Backend checks Alice's ID matches requested ID
4. If mismatch and Alice isn't admin → 403 Forbidden ✓
5. All attempts logged
```

---

## For Frontend Developers

### Use the Auth Hook
```typescript
import { useAuthUser, useAuthorizeUser, validateUserId } from '@/hooks/useAuthContext'

// Get current user
const authUser = useAuthUser()
if (!authUser) {
  return <div>Please log in</div>
}

// Check if can access
if (!useAuthorizeUser(userId)) {
  throw new Error('Forbidden')
}

// Validate format
if (!validateUserId(userId)) {
  throw new Error('Invalid user ID format')
}
```

### In Components
```typescript
// Before generating report
function handleGenerateReport(userId: string) {
  // ✅ Check authentication
  const authUser = useAuthUser()
  if (!authUser?.id) {
    setError('Not authenticated')
    return
  }

  // ✅ Check authorization
  if (!useAuthorizeUser(userId)) {
    setError('You can only generate your own reports')
    return
  }

  // ✅ Now safe to proceed
  generateReport(userId)
}
```

---

## For Backend Developers

### Add Middleware
```typescript
import { authorizeUserAccess } from '../middleware/authorization'

router.get(
  '/:userId',
  authenticate,          // ← Verify JWT
  authorizeUserAccess,   // ← Check ownership
  handler
)
```

### What authorizeUserAccess Does
1. Gets userId from URL parameter
2. Gets authenticated user from JWT
3. Compares IDs
4. If not match and not admin → 403
5. Logs the attempt

### In Handlers
```typescript
router.get('/:userId', authorizeUserAccess, (req, res) => {
  // At this point, we know:
  // ✓ User is authenticated (has valid JWT)
  // ✓ User owns the data (or is admin)
  // ✓ User ID format is valid
  
  const userId = req.params.userId
  const data = getReportForUser(userId)
  res.json(data)
})
```

### Database Queries
```typescript
// ❌ BAD - Doesn't validate user owns data
SELECT * FROM reports WHERE id = $1

// ✅ GOOD - Only return if user owns it
SELECT * FROM reports 
WHERE id = $1 AND user_id = $2
```

---

## Testing

### Quick Test
```bash
# This should work (own data)
curl -H "Authorization: Bearer TOKEN" \
  http://localhost/api/reports/my-user-id

# This should fail with 403 (someone else's data)
curl -H "Authorization: Bearer TOKEN" \
  http://localhost/api/reports/other-user-id

# This should fail with 400 (invalid format)
curl -H "Authorization: Bearer TOKEN" \
  http://localhost/api/reports/user';DROP--
```

### Unit Tests
```bash
npm test -- useAuthContext.test.ts
```

---

## Common Scenarios

### Scenario 1: User Accesses Own Report ✅
```
1. User: alice-123
2. Request: GET /api/reports/alice-123
3. Auth header valid ✓
4. User ID matches ✓
5. Result: 200 OK, report returned
```

### Scenario 2: User Tries to Access Others' Report ❌
```
1. User: alice-123
2. Request: GET /api/reports/bob-456
3. Auth header valid ✓
4. User ID doesn't match ✓
5. User not admin ✓
6. Result: 403 Forbidden, error logged
```

### Scenario 3: Admin Accesses User's Report ✅
```
1. User: admin-user (role: admin)
2. Request: GET /api/reports/alice-123
3. Auth header valid ✓
4. User is admin ✓
5. Result: 200 OK, access logged for audit
```

### Scenario 4: Invalid User ID Format ❌
```
1. User: alice-123
2. Request: GET /api/reports/admin'; DROP--
3. Format validation fails ✗
4. Result: 400 Bad Request
```

---

## Configuration

### User ID Format Rules
✅ Allowed: `a-z`, `A-Z`, `0-9`, `_`, `-`, `.`, `@`
❌ Blocked: Everything else (SQL, quotes, brackets, etc.)

### Role Hierarchy
```
viewer   ← Can only see own data
  ↑
analyst  ← Can see own + export
  ↑
admin    ← Can see any user's data (all logged)
```

---

## Troubleshooting

### "403 Forbidden" on own data
**Cause**: User ID mismatch
**Fix**: 
```typescript
console.log('Auth user:', req.user?.id)
console.log('Requested:', req.params.userId)
// Should be equal
```

### Tests failing
**Cause**: localStorage not cleared between tests
**Fix**:
```typescript
beforeEach(() => {
  localStorage.clear()
})
```

### Database returning all data
**Cause**: Query doesn't filter by user
**Fix**: Add `WHERE user_id = $2` to query

---

## Files to Update

### Minimal Changes (2 files)
1. Add hook to dashboard: `dashboard/src/hooks/useAuthContext.ts`
2. Update component: `src/components/ComplianceReport.tsx`

### Complete Implementation (6 files)
1. Add hook + tests (frontend)
2. Add middleware (backend)
3. Add routes (backend)
4. Update component
5. Update API client
6. Update database queries

---

## Security Checklist

Before shipping to production:

- [ ] `useAuthContext` hook imported and used in components
- [ ] `authorizeUserAccess` middleware on all report routes
- [ ] Database queries include user ID filter
- [ ] Audit logging working
- [ ] Tests passing (25+ test cases included)
- [ ] No hardcoded user IDs in frontend
- [ ] Error messages don't leak sensitive data
- [ ] HTTPS enabled
- [ ] Token validation working

---

## Key Functions Quick Reference

### Frontend
```typescript
useAuthUser()              // Get current user or null
useAuthorizeUser(userId)   // Check if can access this user
useRequireAuth()           // Get user or throw error
validateUserId(userId)     // Check ID format
useHasRole('admin')        // Check if user is admin
useClearAuth()             // Logout user
```

### Backend
```typescript
authorizeUserAccess        // Middleware to check ownership
requireAdmin               // Middleware to require admin
requireAnalyst             // Middleware to require analyst+
validateUserId(userId)     // Check ID format
sanitizeUserId(userId)     // Clean and validate
logDataAccess()            // Log access attempt
```

---

## Common Code Patterns

### Pattern 1: Protect a Route
```typescript
router.get(
  '/:userId',
  authenticate,
  authorizeUserAccess,
  handler
)
```

### Pattern 2: Check in Component
```typescript
if (!useAuthorizeUser(userId)) {
  throw new Error('Forbidden')
}
```

### Pattern 3: Validate Input
```typescript
if (!validateUserId(userId)) {
  res.status(400).json({ error: 'Invalid format' })
  return
}
```

---

## Resources

| Document | Purpose |
|----------|---------|
| `SECURITY_FIX_SUMMARY.md` | High-level overview |
| `AUTHORIZATION_FIX.md` | Complete technical details |
| `IMPLEMENTATION_GUIDE.md` | Step-by-step integration |
| `useAuthContext.test.ts` | Test examples |
| `authorization.ts` | Middleware implementation |
| `reports.ts` | Route implementation |

---

## Get Help

1. **What to check first**: `SECURITY_FIX_SUMMARY.md`
2. **How to implement**: `IMPLEMENTATION_GUIDE.md`
3. **Technical details**: `AUTHORIZATION_FIX.md`
4. **Code examples**: Test files and implementation files
5. **Questions**: Check test cases for expected behavior

---

## At a Glance

| Aspect | Before | After |
|--------|--------|-------|
| Auth Check | ❌ No | ✅ Yes |
| Format Validation | ❌ No | ✅ Yes |
| DB Filtering | ❌ No | ✅ Yes |
| Audit Logging | ❌ No | ✅ Yes |
| Admin Override | ❌ No | ✅ Yes (logged) |
| Security | 🔴 Low | 🟢 High |

---

**Status**: Ready to implement

**Time to code**: ~1-2 hours for minimal fix, ~4-6 hours for complete implementation

**Risk of not fixing**: 🔴 **High** - Data exposure vulnerability

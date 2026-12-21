# Token Cleanup - Quick Reference

## What Was Fixed

**Problem**: Tokens remained in browser storage after logout.
**Solution**: Secure token cleanup from localStorage, sessionStorage, and cookies.

## Quick Start for Developers

### Use the Logout Function
```typescript
import { logout } from '@/auth/access'

// In a logout button
const handleLogout = () => {
  logout()  // Clears all auth data
  navigate('/login')
}
```

### Use in Session Expiration Hook
```typescript
import { useSessionExpiration } from '@/hooks/useSessionExpiration'

export function App() {
  const { signOut } = useSessionExpiration(() => {
    navigate('/login')
  })
  
  // signOut is called automatically on expiration
  // It clears all auth data before callback
}
```

### Manual Cleanup if Needed
```typescript
import { clearAuthenticationData, clearTokenFromMemory } from '@/auth/tokenCleanup'

// Clear all storage
clearAuthenticationData()

// Clear in-memory ref
const tokenRef = useRef<string | null>(null)
clearTokenFromMemory(tokenRef)
```

## What Gets Cleared

| Location | What's Cleared |
|---|---|
| **localStorage** | `auth_token`, `auth_user`, `auth_user_id`, feature flags |
| **sessionStorage** | `proxypay-workbench-authorization`, `proxypay-incomplete-action` |
| **Cookies** | `auth_token`, `session`, `sessionId`, `token` |
| **Memory** | Token references via `clearTokenFromMemory()` |

## Security Features

✓ **Overwrites before deletion** - Token data destroyed, not just removed
✓ **Error handling** - Silently handles private browsing mode
✓ **Defense in depth** - Clears from multiple locations
✓ **Secure flags** - Uses `Secure`, `SameSite=Strict` on cookies
✓ **Pattern matching** - Clears user-specific keys

## Testing Your Code

### Verify Cleanup Works
```javascript
// Open DevTools Console after logout
localStorage.getItem('auth_token')  // Should be null
sessionStorage.getItem('proxypay-workbench-authorization')  // Should be null
document.cookie  // No auth cookies
```

### Run Automated Tests
```bash
npm test -- src/auth/__tests__/tokenCleanup.test.ts
```

## Files Reference

| File | Purpose |
|---|---|
| `src/auth/tokenCleanup.ts` | Core cleanup logic |
| `src/auth/access.ts` | `logout()` function |
| `src/hooks/useSessionExpiration.ts` | Automatic cleanup on expiration |
| `src/auth/__tests__/tokenCleanup.test.ts` | Test suite |

## Common Use Cases

### Case 1: User Clicks Logout Button
```typescript
// 1. Backend clears session (if implemented)
await api.logout()

// 2. Frontend clears storage
logout()

// 3. Redirect
navigate('/login')
```

### Case 2: Session Expires (Automatic)
```typescript
// Already handled by useSessionExpiration hook
// - Shows 5-minute warning dialog
// - Calls clearAuthenticationData() on expiration
// - Redirects to login
```

### Case 3: Authentication Error
```typescript
try {
  const response = await api.fetchData()
} catch (error) {
  if (error.status === 401) {
    // Unauthorized - clear everything
    logout()
    navigate('/login')
  }
}
```

## Troubleshooting

### Tokens Still Present?
```typescript
// Add logging
console.log('Token before cleanup:', localStorage.getItem('auth_token'))
logout()
console.log('Token after cleanup:', localStorage.getItem('auth_token'))
```

### Private Browsing Mode
If running in private browsing, errors are silently caught. This is expected behavior.

### Cookies Not Clearing?
Backend should also clear with `Set-Cookie: auth_token=; Max-Age=0`

## Backend Coordination

Your backend should:
1. Invalidate session on `/logout` endpoint
2. Send `Set-Cookie` headers with `Max-Age=0`
3. Use `Secure`, `HttpOnly`, `SameSite=Strict` flags

Example:
```
Set-Cookie: auth_token=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0
```

## Performance Impact

- **Negligible**: Cleanup completes in <1ms
- **No network calls**: Operates on local storage only
- **No dependencies**: Uses native browser APIs

## Security Checklist

Before shipping:
- [ ] Tokens cleared on logout
- [ ] Tokens cleared on session expiration
- [ ] Non-auth data preserved
- [ ] Error handling in private mode
- [ ] Backend also clears cookies
- [ ] Tests passing

## Resources

- 📖 [Full Implementation Guide](./TOKEN_CLEANUP_GUIDE.md)
- 📊 [Flow Diagram](./TOKEN_CLEANUP_FLOW.md)
- 🔒 [Security Summary](../SECURITY_FIX_SUMMARY.md)
- 🧪 [Tests](./src/auth/__tests__/tokenCleanup.test.ts)

## Questions?

1. Check the [Implementation Guide](./TOKEN_CLEANUP_GUIDE.md) for details
2. Review tests in `src/auth/__tests__/tokenCleanup.test.ts`
3. See the flow diagram in `TOKEN_CLEANUP_FLOW.md`

---

**Version**: 1.0
**Last Updated**: December 2024
**Status**: Ready for Production

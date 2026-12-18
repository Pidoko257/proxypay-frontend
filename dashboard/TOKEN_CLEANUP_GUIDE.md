# Token Cleanup Implementation Guide

## Overview

This guide documents the secure token cleanup implementation for the ProxyPay Dashboard. The solution addresses the security concern of tokens remaining in JavaScript objects and browser storage after logout or session expiration.

## Problem Statement

**Issue**: Tokens remain in JavaScript objects within browser storage, creating security risks:
- **localStorage**: Tokens persisted beyond intended lifetime
- **sessionStorage**: Session tokens not properly cleared on logout
- **Memory Objects**: JavaScript objects holding token references
- **Cookies**: Authentication cookies not cleared with appropriate flags

**Risk**: An attacker with access to the device could recover authentication tokens, gaining unauthorized access.

## Solution Overview

The implementation provides secure token cleanup through:
1. **Explicit deletion** of all auth-related storage keys
2. **Secure overwriting** of sensitive data before removal
3. **Cookie clearing** with httpOnly, secure, and sameSite flags
4. **Memory management** for token references
5. **Comprehensive coverage** of all auth data locations

## Implementation Details

### Core Module: `src/auth/tokenCleanup.ts`

This module provides two main functions:

#### `clearAuthenticationData()`
Completely clears all authentication data from storage:

```typescript
import { clearAuthenticationData } from '@/auth/tokenCleanup'

// Call on logout or session expiration
clearAuthenticationData()
```

**What it clears:**
- `auth_token` - JWT token from localStorage
- `auth_user` - User object from localStorage
- `auth_user_id` - User ID from localStorage
- `proxypay-workbench-authorization` - Authorization data from sessionStorage
- `proxypay-incomplete-action` - Pending actions from sessionStorage
- `proxypay.feature-flags.session` - Session flags from localStorage
- `proxypay.feature-flags.*.{userId}` - User-specific flags from localStorage
- Cookies: `auth_token`, `session`, `sessionId`, `token`

**Security Features:**
- **Overwriting**: Each value is overwritten with asterisks (at least 32 chars) before deletion
- **Error Handling**: Silently handles unavailable storage (private browsing, quota exceeded)
- **Pattern Matching**: Removes user-specific keys matching auth patterns
- **Cookie Flags**: Clears cookies with secure, httpOnly, and sameSite flags

#### `clearTokenFromMemory(ref)`
Clears token references from JavaScript objects:

```typescript
const tokenRef = useRef<string | null>(null)
// Later, when clearing:
clearTokenFromMemory(tokenRef)
```

### Integration Points

#### 1. Session Expiration Hook

**File**: `src/hooks/useSessionExpiration.ts`

```typescript
import { clearAuthenticationData } from '@/auth/tokenCleanup'

export function useSessionExpiration(onExpired: () => void) {
  const signOut = useCallback(() => {
    clearAuthenticationData()  // Clears all auth data
    onExpired()                // Callback to redirect, etc.
  }, [onExpired])

  // ... rest of implementation
}
```

**When it's called:**
- When session token expires
- When user clicks "Sign Out"
- When authentication error occurs

#### 2. Access Control Module

**File**: `src/auth/access.ts`

Provides a `logout()` function that calls the cleanup:

```typescript
import { logout } from '@/auth/access'

// Use in components:
const handleLogout = () => {
  logout()
  navigate('/login')
}
```

## Security Best Practices

### 1. Explicit Overwriting Before Deletion
```typescript
// Don't just delete:
localStorage.removeItem('auth_token')  // ❌ Token may be recoverable

// Instead, overwrite first:
localStorage.setItem('auth_token', '*'.repeat(value.length))
localStorage.removeItem('auth_token')  // ✅ Token data destroyed
```

### 2. Cookie Flags
```typescript
// Clear cookies with appropriate flags:
document.cookie = `auth_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; secure; samesite=strict;`
```

Recommended cookie settings:
- `Secure`: Only transmitted over HTTPS
- `HttpOnly`: Not accessible from JavaScript (backend should set)
- `SameSite=Strict`: Not sent in cross-site requests
- `Max-Age=0` or past `Expires`: Immediately expires

### 3. Backend Coordination
Your backend should also:
1. Clear session tokens in response headers
2. Set `Set-Cookie` headers with `Max-Age=0` for authentication cookies
3. Invalidate session IDs server-side
4. Use `Cache-Control: no-store` for sensitive responses

Example backend response:
```
Set-Cookie: auth_token=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0
Set-Cookie: sessionId=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0
Cache-Control: no-store, no-cache, must-revalidate, max-age=0
```

### 4. Logout Flow
Recommended logout flow:
```typescript
async function handleLogout() {
  // 1. Call backend logout endpoint (server clears cookies)
  await proxyPayAPI.logout()

  // 2. Clear client-side storage
  clearAuthenticationData()

  // 3. Clear in-memory state
  clearTokenFromMemory(tokenRef)

  // 4. Redirect to login
  navigate('/login')
}
```

## Testing

### Manual Testing
1. **Login** to the dashboard
2. **Wait for session expiration** or click logout
3. **Verify clearing**:
   ```javascript
   // Open DevTools Console
   console.log(localStorage.getItem('auth_token'))    // null
   console.log(sessionStorage.getItem('proxypay-workbench-authorization'))  // null
   console.log(document.cookie)                        // No auth cookies
   ```

4. **Attempt to use token**: Should be rejected by backend

### Automated Testing
Test file: `src/auth/__tests__/tokenCleanup.test.ts`

Run tests:
```bash
# Using Jest (if configured)
npm test -- src/auth/__tests__/tokenCleanup.test.ts

# Or run with your test runner
npm run test:auth-cleanup
```

**What's tested:**
- Each storage key is cleared individually
- All keys are cleared together
- Non-auth keys are preserved
- Memory references are nullified
- Error handling in private browsing mode

## Troubleshooting

### Tokens Still Present After Logout
**Possible causes:**
1. `clearAuthenticationData()` not called - add logging:
   ```typescript
   console.log('Clearing auth data...')
   clearAuthenticationData()
   console.log('Auth data cleared')
   ```

2. Backend not clearing cookies - verify Set-Cookie headers in Network tab

3. Token in memory object - ensure `clearTokenFromMemory()` is called

### Cookies Won't Clear
**Solutions:**
1. Verify cookie path matches original: `path=/` vs `path=/dashboard`
2. Check if httpOnly flag prevents deletion (expected behavior)
3. Backend should clear: add `Max-Age=0` to logout response

### Private Browsing Mode Errors
**Expected behavior**: Errors are silently caught. Verify with:
```typescript
try {
  localStorage.setItem('test', '1')
} catch (e) {
  console.log('Private mode detected')
}
```

## Compliance Checklist

- [ ] Token cleared from localStorage on logout
- [ ] Token cleared from sessionStorage on logout
- [ ] Token overwritten before deletion
- [ ] Cookies cleared with appropriate flags
- [ ] User-specific keys removed (feature flags)
- [ ] Memory references nullified
- [ ] Backend also clears session on logout
- [ ] Error handling for unavailable storage
- [ ] Tests pass for all storage locations
- [ ] No token leakage in memory dumps

## References

- [OWASP - Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [MDN - localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage)
- [MDN - sessionStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage)
- [MDN - Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie)
- [CWE-613: Insufficient Session Expiration](https://cwe.mitre.org/data/definitions/613.html)

## Next Steps

1. **Review** the implementation in `src/auth/tokenCleanup.ts`
2. **Verify** integration in `src/hooks/useSessionExpiration.ts`
3. **Test** the logout flow end-to-end
4. **Coordinate** with backend team on cookie clearing
5. **Monitor** for token-related security incidents

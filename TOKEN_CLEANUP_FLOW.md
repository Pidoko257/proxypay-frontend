# Token Cleanup Flow Diagram

## User Logout Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                     User Initiates Logout                       │
│                                                                   │
│  - Clicks "Sign Out" button                                     │
│  - Browser tab closed                                           │
│  - Session expires (after 5 min warning)                        │
│  - Authentication error occurs                                  │
└──────────────────────────────┬──────────────────────────────────┘
                               │
                               ▼
                 ┌─────────────────────────────┐
                 │  clearAuthenticationData()  │
                 │  (tokenCleanup.ts)          │
                 └────────────┬────────────────┘
                              │
                ┌─────────────┼──────────────┐
                │             │              │
                ▼             ▼              ▼
        ┌──────────────┐ ┌──────────────┐ ┌──────────┐
        │ localStorage │ │sessionStorage│ │ Cookies  │
        └──────┬───────┘ └──────┬───────┘ └────┬─────┘
               │                │              │
               │                │              │
        ┌──────▼─────────────────▼──┐          │
        │ Clear Auth Storage Keys    │          │
        │                            │          │
        │ 1. Overwrite with *'s      │    ┌─────▼──────────────┐
        │ 2. Remove key              │    │ Clear Cookie Flags │
        │ 3. Verify null             │    │                    │
        └──────┬────────────────────┘    │ 1. Max-Age=0       │
               │                         │ 2. Path=/          │
               │                         │ 3. Secure flag     │
               │                         │ 4. SameSite=Strict │
               │                         └─────┬──────────────┘
               │                               │
               ▼                               ▼
        ┌──────────────────────────────────────────────┐
        │      Keys Cleared from Storage               │
        │                                               │
        │  ✓ auth_token        → null                 │
        │  ✓ auth_user         → null                 │
        │  ✓ auth_user_id      → null                 │
        │  ✓ proxypay.*        → null (all patterns)  │
        │  ✓ Cookies           → expired               │
        └──────────────┬───────────────────────────────┘
                       │
                       ▼
        ┌──────────────────────────────┐
        │  Optional: Clear Memory Refs  │
        │  clearTokenFromMemory(ref)    │
        │                               │
        │  tokenRef.current = null      │
        └──────────────┬────────────────┘
                       │
                       ▼
        ┌──────────────────────────────┐
        │  Redirect to Login Page       │
        │  navigate('/login')           │
        └──────────────────────────────┘
```

## Storage Cleanup Details

### localStorage Cleanup

```
┌─────────────────────────────────────────────────────────┐
│  localStorage Before Logout                             │
├─────────────────────────────────────────────────────────┤
│  auth_token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." │
│  auth_user: {"role":"admin","id":"123"}                 │
│  auth_user_id: "user-123"                               │
│  proxypay.feature-flags.session: {"flag":true}         │
│  proxypay.feature-flags.user.user-123: {...}           │
│  app-setting: "value"  (preserved)                      │
└─────────────────────────────────────────────────────────┘
              │
              │  clearAuthenticationData()
              ▼
┌──────────────────────────────────────────────────────────┐
│  Step 1: Overwrite with *'s (before deletion)           │
├──────────────────────────────────────────────────────────┤
│  auth_token: "****...****" (minimum 32 chars)           │
│  auth_user: "****...****"                                │
│  auth_user_id: "****...****"                             │
└──────────────────────────────────────────────────────────┘
              │
              ▼
┌──────────────────────────────────────────────────────────┐
│  Step 2: Remove keys                                    │
├──────────────────────────────────────────────────────────┤
│  localStorage.removeItem('auth_token')                  │
│  localStorage.removeItem('auth_user')                   │
│  localStorage.removeItem('auth_user_id')                │
└──────────────────────────────────────────────────────────┘
              │
              ▼
┌──────────────────────────────────────────────────────────┐
│  localStorage After Logout                              │
├──────────────────────────────────────────────────────────┤
│  auth_token: null                                       │
│  auth_user: null                                        │
│  auth_user_id: null                                     │
│  proxypay.feature-flags.session: null                  │
│  proxypay.feature-flags.user.user-123: null            │
│  app-setting: "value"  ✓ preserved                      │
└──────────────────────────────────────────────────────────┘
```

### sessionStorage Cleanup

```
┌──────────────────────────────────────────────────┐
│  sessionStorage Before Logout                    │
├──────────────────────────────────────────────────┤
│  proxypay-workbench-authorization: "secret"     │
│  proxypay-incomplete-action: "data"              │
└──────────────────────────────────────────────────┘
              │
              ▼
        ┌────────────────┐
        │ Overwrite      │
        │ Remove         │
        └────────────────┘
              │
              ▼
┌──────────────────────────────────────────────────┐
│  sessionStorage After Logout                     │
├──────────────────────────────────────────────────┤
│  proxypay-workbench-authorization: null         │
│  proxypay-incomplete-action: null               │
└──────────────────────────────────────────────────┘
```

### Cookie Cleanup

```
┌────────────────────────────────────────────────────┐
│  Cookies Before Logout (from Set-Cookie headers)  │
├────────────────────────────────────────────────────┤
│  auth_token=xyz123; Path=/; Secure; HttpOnly;     │
│  sessionId=abc456; Path=/; Secure; HttpOnly;      │
│  Other=value                                       │
└────────────────────────────────────────────────────┘
              │
              ▼
        ┌──────────────────────────────┐
        │  Set Cookie with Max-Age=0   │
        │  Expires=Thu, 01 Jan 1970    │
        │  Secure; SameSite=Strict     │
        └──────────────────────────────┘
              │
              ▼
┌────────────────────────────────────────────────────┐
│  Cookies After Logout (expired & removed)         │
├────────────────────────────────────────────────────┤
│  auth_token: [EXPIRED]                            │
│  sessionId: [EXPIRED]                             │
│  Other: value  ✓ preserved (if not auth-related)  │
└────────────────────────────────────────────────────┘
```

## Component Integration

```
┌────────────────────────────────────────────────────────────┐
│  App Component (App.tsx)                                  │
├────────────────────────────────────────────────────────────┤
│                                                             │
│  useSessionExpiration(handleSessionExpired)                │
│         │                                                  │
│         └─► signOut() callback                             │
│             └─► clearAuthenticationData()                  │
│                 └─► Clears all storage                    │
│                 └─► Calls onExpired()                      │
│                     └─► Redirects to login                 │
│                                                             │
└────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────┐
│  LogoutButton Component                                   │
├────────────────────────────────────────────────────────────┤
│                                                             │
│  onClick:                                                  │
│    logout()  (from access.ts)                             │
│    └─► clearAuthenticationData()                          │
│        └─► Clears all storage                             │
│    navigate('/login')                                     │
│                                                             │
└────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────┐
│  SessionExpirationDialog Component                        │
├────────────────────────────────────────────────────────────┤
│                                                             │
│  User clicks "Sign Out":                                  │
│    signOut()                                              │
│    └─► clearAuthenticationData()                          │
│        └─► Clears all storage                             │
│    └─► onExpired() callback                               │
│        └─► Redirects to login                             │
│                                                             │
└────────────────────────────────────────────────────────────┘
```

## Error Handling

```
                        clearAuthenticationData()
                               │
                   ┌───────────┼───────────┐
                   │           │           │
            ┌──────▼──────┐    │    ┌──────▼──────┐
            │localStorage │    │    │sessionStorage│
            │   cleanup   │    │    │   cleanup    │
            └──────┬──────┘    │    └──────┬───────┘
                   │           │           │
        ┌──────────▼──┐    ┌───▼────────────▼──────────┐
        │ Error?      │    │                           │
        │ (private    │    │  Error Handling          │
        │  mode,      │    │  (graceful degradation) │
        │  quota)     │    │                          │
        └──────┬──────┘    │  - Continue cleanup      │
               │           │  - Log to console        │
        ┌──────▼─────┐     │  - Don't throw errors    │
        │ Catch      │     │                          │
        │ Silently   │     │                          │
        │ Continue   │     │                          │
        └──────┬─────┘     │                          │
               └───────────▼──────────────────────────┘
                           │
                           ▼
                  Try next cleanup task
                  (cookies, etc.)
```

## Security Properties

```
┌─────────────────────────────────────────────────────────┐
│  Token Data Lifecycle                                   │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  1. CREATED                                             │
│     eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...           │
│     (stored in localStorage)                            │
│                                                          │
│  2. IN USE                                              │
│     eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...           │
│     (sent in Authorization headers)                     │
│                                                          │
│  3. LOGOUT INITIATED                                    │
│     ┌─ clearAuthenticationData() called               │
│     │                                                  │
│  4. OVERWRITTEN (Secure Deletion)                       │
│     ****...****                                        │
│     (original token data destroyed)                    │
│     [Not recoverable even with memory inspection]      │
│                                                          │
│  5. REMOVED                                             │
│     localStorage.removeItem('auth_token')             │
│     (key removed from storage)                         │
│                                                          │
│  6. NULL STATE                                          │
│     localStorage.getItem('auth_token') → null         │
│     [Token completely cleared]                         │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

## Key-Value Tracking

```
Key Name                                  Before      After   Preserved?
──────────────────────────────────────────────────────────────────────────
auth_token                                value       null    NO
auth_user                                 JSON        null    NO
auth_user_id                              id          null    NO
proxypay-workbench-authorization         value       null    NO
proxypay-incomplete-action               value       null    NO
proxypay.feature-flags.session           JSON        null    NO
proxypay.feature-flags.user.{userId}    JSON        null    NO
proxypay.feature-flags.config.{userId}  JSON        null    NO
app-setting                              value       value   YES ✓
other-non-auth                           value       value   YES ✓
```

---

**Legend:**
- ✓ Cleared with security (overwrite + remove)
- ✗ Cleared
- ⚠ Partial (some instances)
- ? Preserved (not auth-related)

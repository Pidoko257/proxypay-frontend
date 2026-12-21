# Implementation Guide: User Authorization for Reports

This guide walks through integrating the authorization fix into the existing ProxyPay frontend codebase.

## Files Created

1. **`dashboard/src/hooks/useAuthContext.ts`** - Authentication/authorization hook
2. **`dashboard/src/hooks/__tests__/useAuthContext.test.ts`** - Unit tests
3. **`backend/middleware/authorization.ts`** - Authorization middleware
4. **`backend/routes/reports.ts`** - Secure report endpoints
5. **`AUTHORIZATION_FIX.md`** - Detailed documentation

## Step-by-Step Integration

### Phase 1: Frontend (Client-Side Authorization)

#### 1.1 Install the Hook

The `useAuthContext.ts` hook is already created. It provides:
- `useAuthUser()` - Get current authenticated user
- `useAuthorizeUser(userId)` - Check if user can access a specific user ID
- `validateUserId(userId)` - Validate user ID format
- `useRequireAuth()` - Require authentication or throw
- `useHasRole(role)` - Check user role hierarchy

#### 1.2 Update ComplianceReport Component

**File**: `src/components/ComplianceReport.tsx`

Add this import:
```typescript
import { useAuthUser, useAuthorizeUser } from '../hooks/useAuthContext'
```

Update component:
```typescript
export default function ComplianceReport(): JSX.Element {
  const authUser = useAuthUser()
  const [config, setConfig] = useState<ReportConfig>(DEFAULT_CONFIG)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!authUser) {
      setError('Not authenticated. Please log in.')
      return
    }
    setConfig(loadConfig())
  }, [authUser])

  function handleGenerate() {
    if (!authUser?.id) {
      setError('Not authenticated. Please log in.')
      return
    }

    try {
      const html = buildReportHTML(config, reportId, authUser.id)
      // ... rest of generate logic
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate report')
    }
  }

  if (!authUser) {
    return (
      <div className="cr-container">
        <div style={{ color: 'red', padding: '20px' }}>
          ⚠️ Not authenticated. Please log in to generate reports.
        </div>
      </div>
    )
  }

  return (
    <div>
      {error && <div style={{ color: 'red', marginBottom: '16px' }}>{error}</div>}
      {/* ... rest of component ... */}
    </div>
  )
}
```

#### 1.3 Update ReportGenerator

**File**: `src/analytics/report-generator.ts`

```typescript
export interface FilterMetadata {
  startDate: string
  endDate: string
  endpoint: string
  method: string
  statusCode: string
  minResponseTime: number
  maxResponseTime: number
  userId?: string  // Add this line
}

export class ReportGenerator {
  static generateJsonReport(
    analytics: AnalyticsResult,
    filters?: FilterMetadata,
    userId?: string  // Add this parameter
  ): string {
    const report = {
      metadata: {
        generatedAt: new Date().toISOString(),
        generatedBy: userId,  // Track who generated the report
        filters: filters || null,
      },
      analytics,
    }
    return JSON.stringify(report, null, 2)
  }
  
  // ... other methods
}
```

#### 1.4 Create Report API Service

**File**: `dashboard/src/services/reportAPI.ts`

```typescript
import axios, { AxiosInstance } from 'axios'
import { validateUserId } from '../hooks/useAuthContext'

class ReportAPI {
  private client: AxiosInstance

  constructor(baseURL = '/api') {
    this.client = axios.create({
      baseURL,
      withCredentials: true,
      headers: {
        'Content-Type': 'application/json',
      },
    })
  }

  async getReport(userId: string) {
    if (!validateUserId(userId)) {
      throw new Error('Invalid user ID format')
    }
    const { data } = await this.client.get(`/reports/${userId}`)
    return data
  }

  async exportReport(userId: string, format: 'csv' | 'json' | 'pdf' = 'csv') {
    if (!validateUserId(userId)) {
      throw new Error('Invalid user ID format')
    }
    
    const { data } = await this.client.post(`/reports/${userId}/export`, {
      format,
    })
    return data
  }

  async downloadReport(userId: string, format: 'csv' | 'json' | 'pdf' = 'csv') {
    if (!validateUserId(userId)) {
      throw new Error('Invalid user ID format')
    }

    const response = await this.client.get(`/reports/${userId}/export`, {
      params: { format },
      responseType: 'blob',
    })

    const url = window.URL.createObjectURL(response.data)
    const link = document.createElement('a')
    link.href = url
    link.download = `report-${userId}-${Date.now()}.${format}`
    link.click()
    window.URL.revokeObjectURL(url)
  }
}

export const reportAPI = new ReportAPI()
```

#### 1.5 Create ReportDownloader Component

**File**: `dashboard/src/components/ReportDownloader.tsx`

```typescript
import React, { useState } from 'react'
import { useAuthUser } from '../hooks/useAuthContext'
import { reportAPI } from '../services/reportAPI'

export function ReportDownloader() {
  const authUser = useAuthUser()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleDownload(format: 'csv' | 'json' | 'pdf') {
    if (!authUser?.id) {
      setError('Not authenticated')
      return
    }

    setLoading(true)
    setError('')

    try {
      await reportAPI.downloadReport(authUser.id, format)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed')
    } finally {
      setLoading(false)
    }
  }

  if (!authUser) {
    return <div>Please log in</div>
  }

  return (
    <div>
      {error && <div style={{ color: 'red', marginBottom: '10px' }}>{error}</div>}
      <button onClick={() => handleDownload('csv')} disabled={loading}>
        {loading ? 'Downloading...' : '📥 Download CSV'}
      </button>
      <button onClick={() => handleDownload('json')} disabled={loading}>
        Download JSON
      </button>
      <button onClick={() => handleDownload('pdf')} disabled={loading}>
        Download PDF
      </button>
    </div>
  )
}
```

#### 1.6 Run Frontend Tests

```bash
cd dashboard
npm test -- useAuthContext.test.ts
```

---

### Phase 2: Backend (Server-Side Authorization)

#### 2.1 Set Up Authentication Middleware

If you don't have one, create: **`backend/middleware/authentication.ts`**

```typescript
import { Request, Response, NextFunction } from 'express'

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string
    email: string
    role: 'admin' | 'analyst' | 'viewer'
  }
}

export function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.split(' ')[1]

  if (!token) {
    res.status(401).json({ error: 'No token provided' })
    return
  }

  try {
    // Verify JWT and attach user to request
    const decoded = verifyJWT(token) // Your JWT verification logic
    req.user = decoded
    next()
  } catch {
    res.status(401).json({ error: 'Invalid token' })
  }
}

function verifyJWT(token: string) {
  // Implement JWT verification using your secret key
  // This is a placeholder
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('Invalid token format')
  
  const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString())
  return payload
}
```

#### 2.2 Add Authorization Middleware

The file `backend/middleware/authorization.ts` is already created. Verify it contains:
- `authorizeUserAccess` - Main authorization middleware
- `requireAdmin` - Admin-only restriction
- `validateUserId` - Format validation
- `logDataAccess` - Audit logging

#### 2.3 Set Up Report Routes

The file `backend/routes/reports.ts` is already created. It includes:
- `GET /api/reports/:userId` - Retrieve report
- `POST /api/reports/:userId/export` - Export report
- `DELETE /api/reports/:userId/:reportId` - Delete report

#### 2.4 Register Routes in Express App

**File**: `backend/app.ts` or `backend/server.ts`

```typescript
import express from 'express'
import { authenticate } from './middleware/authentication'
import reportRoutes from './routes/reports'

const app = express()

// ... other middleware ...

// Register report routes with authentication required
app.use('/api/reports', authenticate, reportRoutes)

export default app
```

#### 2.5 Verify Database Queries

For each report-related query, ensure they filter by authenticated user:

**Example - PostgreSQL**:
```sql
-- WRONG: Doesn't filter by authenticated user
SELECT * FROM reports WHERE id = $1;

-- CORRECT: Filters by both ID and authenticated user
SELECT * FROM reports 
WHERE id = $1 AND user_id = $2;
```

**Example - MongoDB**:
```typescript
// WRONG
const report = await db.collection('reports').findOne({ _id: reportId })

// CORRECT
const report = await db.collection('reports').findOne({
  _id: reportId,
  user_id: authenticatedUserId
})
```

---

### Phase 3: Testing

#### 3.1 Frontend Unit Tests

```bash
cd dashboard
npm test -- useAuthContext.test.ts
```

Expected output: All tests should pass ✓

#### 3.2 Backend Integration Tests

**File**: `backend/__tests__/reports.integration.test.ts`

```typescript
import request from 'supertest'
import app from '../app'

describe('Report Authorization', () => {
  let userToken: string
  let adminToken: string

  beforeAll(() => {
    userToken = generateTestToken({ id: 'user-123', role: 'viewer' })
    adminToken = generateTestToken({ id: 'admin-1', role: 'admin' })
  })

  it('allows users to access their own reports', async () => {
    const res = await request(app)
      .get('/api/reports/user-123')
      .set('Authorization', `Bearer ${userToken}`)

    expect(res.status).toBe(200)
  })

  it('denies access to other users\' reports', async () => {
    const res = await request(app)
      .get('/api/reports/user-456')
      .set('Authorization', `Bearer ${userToken}`)

    expect(res.status).toBe(403)
  })

  it('allows admins to access any report', async () => {
    const res = await request(app)
      .get('/api/reports/user-456')
      .set('Authorization', `Bearer ${adminToken}`)

    expect(res.status).toBe(200)
  })

  it('rejects invalid user ID formats', async () => {
    const res = await request(app)
      .get('/api/reports/invalid@user')
      .set('Authorization', `Bearer ${userToken}`)

    expect(res.status).toBe(400)
  })
})
```

Run tests:
```bash
npm test -- reports.integration.test.ts
```

#### 3.3 Manual Security Testing

Test these scenarios:

1. **Own Data Access** (should work)
   ```bash
   curl -H "Authorization: Bearer USER_TOKEN" \
     http://localhost:3000/api/reports/user-123
   ```

2. **Other User's Data** (should be blocked)
   ```bash
   curl -H "Authorization: Bearer USER_TOKEN" \
     http://localhost:3000/api/reports/user-456
   ```
   Expected: 403 Forbidden

3. **Admin Access** (should work)
   ```bash
   curl -H "Authorization: Bearer ADMIN_TOKEN" \
     http://localhost:3000/api/reports/user-456
   ```

4. **Invalid Format** (should be blocked)
   ```bash
   curl -H "Authorization: Bearer USER_TOKEN" \
     http://localhost:3000/api/reports/user';DROP--
   ```
   Expected: 400 Bad Request

---

### Phase 4: Deployment

#### 4.1 Pre-Deployment Checklist

- [ ] All frontend tests passing
- [ ] All backend tests passing
- [ ] Authorization middleware added to all report endpoints
- [ ] Database queries include user ID filtering
- [ ] Audit logging implemented
- [ ] Error messages don't leak sensitive info
- [ ] HTTPS enabled in production
- [ ] Token validation working correctly

#### 4.2 Deployment Steps

**1. Deploy Backend First** (zero downtime)
```bash
# Build
npm run build

# Deploy to staging
npm run deploy:staging

# Run tests in staging
npm run test:staging

# Deploy to production
npm run deploy:production
```

**2. Monitor Logs**
```bash
# Watch for 403 Forbidden errors
tail -f /var/log/app/error.log | grep "403"

# Monitor audit log for suspicious patterns
tail -f /var/log/app/audit.log
```

**3. Deploy Frontend** (can be deployed anytime after backend)
```bash
cd dashboard

# Build
npm run build

# Deploy
npm run deploy:production
```

#### 4.3 Post-Deployment Validation

```bash
# Test own data access
curl -H "Authorization: Bearer TEST_TOKEN" \
  https://api.proxypay.com/api/reports/test-user

# Test unauthorized access (should fail)
curl -H "Authorization: Bearer TEST_TOKEN" \
  https://api.proxypay.com/api/reports/other-user

# Check audit logs
SELECT * FROM audit_logs 
WHERE timestamp > NOW() - INTERVAL '1 hour'
ORDER BY timestamp DESC;
```

---

## Troubleshooting

### Issue: 401 Unauthorized on all requests

**Solution**: Check token validation in authentication middleware.
```typescript
// Verify token is being parsed correctly
console.log('Token:', req.headers.authorization)
console.log('User:', req.user)
```

### Issue: 403 Forbidden even for own data

**Solution**: Verify user ID matches.
```typescript
// Debug: Log the comparison
console.log('Authenticated User ID:', req.user?.id)
console.log('Requested User ID:', req.params.userId)
console.log('Match:', req.user?.id === req.params.userId)
```

### Issue: Audit logs not being written

**Solution**: Check database connection and permissions.
```typescript
// Test database write
await logDataAccess('test-user', 'test-target', 'view', true)
```

### Issue: Valid user IDs being rejected

**Solution**: Check validateUserId function.
```typescript
// Test validation
console.log(validateUserId('user-123')) // Should be true
console.log(validateUserId('user_456')) // Should be true
console.log(validateUserId('user@email.com')) // Should be true
```

---

## Security Verification Checklist

After deployment, verify:

✅ Users cannot access other users' reports  
✅ Admins can audit other users' reports with logging  
✅ All database queries filter by authenticated user  
✅ Audit logs record all data access attempts  
✅ Invalid user IDs are rejected  
✅ Tokens are validated on every request  
✅ Error messages don't leak internal details  
✅ Logs show authorization checks working  

---

## Additional Resources

- **AUTHORIZATION_FIX.md** - Complete technical documentation
- **useAuthContext.test.ts** - Unit test examples
- **reports.ts** - Backend route implementation
- **authorization.ts** - Middleware implementation

---

## Questions or Issues?

If you encounter problems during implementation:

1. Check test files for expected behavior
2. Review documentation in AUTHORIZATION_FIX.md
3. Verify all middleware is registered correctly
4. Check audit logs for detailed error information
5. Ensure database queries include user ID filtering


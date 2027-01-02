# Implementation contract · proposed

## Architecture and boundaries

The React app calls relative /api paths. During development, Vite proxies /api to the local Express server and preserves the prefix. For deployment, use a same-origin /api rewrite from Vercel to the Render service. Confirm cookie forwarding, request origin, logout, no caching and deep links in the deployed browser. A single Express origin serving the Vite build is a fallback.

Keep one API process. Start with a small layout and add feature files only when necessary.

| Boundary | Responsibility |
| --- | --- |
| web/src/features | Auth, employees, attendance and report screens. TanStack Query handles remote state. React Hook Form and Zod handle form feedback. |
| api/src/app.ts | Build the Express app without binding a port. Attach parsing, limits, routes and final error handling. |
| api/src/server.ts | Validate environment, open MongoDB, ensure indexes and start listening. Shut down cleanly. |
| api/src/middleware | Resolve the signed-in user, enforce first-login rules and check roles. |
| api/src/modules | Keep routes, controller, schema, service and Mongoose model near each feature. Controllers translate HTTP. Services enforce rules. |
| api/src/modules/attendance | Own session writes and the shared pure calculation for daily and monthly totals. The reports feature reuses it. |

Example request: an employee clicks Check out. The browser sends a session ID. Express verifies the account and validates input. The service closes the matching open session owned by that user. The controller returns the updated record. The UI refetches today, active session and affected history.

## Data model

| Collection | Fields |
| --- | --- |
| users | _id (ObjectId), email (trimmed, lowercase), fullName, role (ADMIN or EMPLOYEE), active (boolean), passwordHash (excluded by default), mustChangePassword, sessionVersion (integer), createdAt, updatedAt |
| Employee fields on users | employeeCode (trimmed, uppercase), phone (string), department, designation. Required for EMPLOYEE. |
| workSessions | _id, employeeId (ObjectId referencing users._id), checkInAt (Date), checkOutAt (Date or explicit null), createdAt, updatedAt |

A user can have many work sessions. Do not store derived daily totals or a duplicate “checked in” flag. Employee records live on the user because there is one account per person. Attendance grows independently, so it uses its own collection.

Make normalized email unique across users. Make employeeCode unique for employees with a partial index on role. Use a compound index on employeeId and checkInAt for range reads. Enforce the open-session rule at the database boundary.

```ts
workSessionSchema.index(
  { employeeId: 1 },
  { unique: true, partialFilterExpression: { checkOutAt: null }, name: 'one_open_per_employee' }
)
```

- Wait for the indexes before accepting attendance requests. Verify the named index in a real disposable test database. A mocked repository cannot prove this rule.
- **Check in.** Insert one session with the authenticated user’s ID, a server time and an explicit null checkout. Translate the specific unique index conflict to 409 ALREADY_CHECKED_IN. Never rely on a read followed by an unguarded insert.
- **Check out.** Use one conditional findOneAndUpdate filtered by _id, employeeId from authentication and checkOutAt: null. Use a server timestamp, ensure end is no earlier than start and return the updated record. A missing match returns 409 NO_MATCHING_SESSION without revealing another user’s records. A stale tab cannot close the next shift.
- **Deactivate.** Restrict the update to an employee. Set active to false and increment sessionVersion. Requests beginning after deactivation fail. A write already authorized may finish concurrently. An incomplete record remains visible to the admin as Unclosed. No administrative editing of time is assumed.

## HTTP surface

Paths below are relative to /api.

| Method and path | Access | Input and success |
| --- | --- | --- |
| GET /health | Public | 200 with {"status":"ok"}. Liveness only. No environment or database details. |
| POST /auth/login | Public | email, password. 200 with safe account data and session cookie. A flag indicates password replacement. |
| GET /auth/me | Signed in, including restricted | 200 with id, fullName, email, role and mustChangePassword. |
| POST /auth/change-password | Signed in, including restricted | currentPassword and newPassword. 200 with safe account data and a replacement session cookie. |
| POST /auth/logout | Signed in, including restricted | Empty JSON object. 204 after revocation and cookie clearing. |
| GET /employees | Admin | Optional literal name `search`, `status` (active or inactive), `page` (default 1), and `limit` (default 20, max 100). 200 with `employees` and `pagination` (`page`, `limit`, `total`, `totalPages`). |
| POST /employees | Admin | employeeCode, fullName, email, phone, department and designation. 201 with safe profile and temporaryPassword once. |
| GET /employees/:id | Admin | 200 with one employee profile. |
| PATCH /employees/:id | Admin | One or more editable fields from fullName, email, phone, department and designation. 200 with updated profile. |
| POST /employees/:id/deactivate | Admin | Empty JSON object. 204. Never target an admin. |
| GET /me/attendance | Employee | Optional `month=YYYY-MM` (years 1000–9999), default current local month. 200 with `month`, `timeZone`, grouped `days`, `completedMs`, and current `activeSession`. One month bounds the response, with no pagination of day rows. |
| GET /me/attendance/today | Employee | 200 with `date`, `timeZone`, `serverTime`, `sessions`, `completedMs`, and current `activeSession`, including an overnight check-in. |
| POST /me/check-in | Employee | Empty JSON object. 201 with `session` and `activeSession`. |
| POST /me/check-out | Employee | `sessionId` only. 200 with the closed `session` and null `activeSession`. |
| GET /reports/attendance | Admin | Required `employeeId` (ObjectId) and `month=YYYY-MM` (years 1000–9999). Returns 200 for an active or inactive employee. Invalid filters return 400. Missing employees and admin targets return 404. |

Employee routes require an active admin session with password replacement completed. Profiles expose only the ID, employee code, name, email, phone, department, designation, and active status. Updates apply to active employees and keep the code fixed. Deactivating an already inactive employee returns 204 without changing the session version again. Admin IDs return 404 on employee routes.

Personal attendance requires an active employee session with password replacement completed. The API derives ownership from that session and requires the existing CSRF checks for writes. `activeSession` is null when checked out. A deactivated employee loses access while their work sessions retain their original timestamps. An open session remains unclosed and contributes zero completed time.

Typical daily response for a completed day, shown inside the report’s days array. Each session ID refers to the original record. When a session spans a boundary, return a clipped segment on each affected day. Use null for the actual end of unfinished work.

```json
{
  "date": "2026-12-01",
  "completedMs": 26100000,
  "sessions": [
    {"sessionId":"650000000000000000001001","start":"2026-12-01T03:30:00Z","end":"2026-12-01T07:00:00Z","checkInAt":"2026-12-01T03:30:00Z","checkOutAt":"2026-12-01T07:00:00Z","completedMs":12600000,"status":"CLOSED"},
    {"sessionId":"650000000000000000001002","start":"2026-12-01T07:45:00Z","end":"2026-12-01T11:30:00Z","checkInAt":"2026-12-01T07:45:00Z","checkOutAt":"2026-12-01T11:30:00Z","completedMs":13500000,"status":"CLOSED"}
  ]
}
```

The admin report is read-only and uses the existing admin session, account activity, and first-login guards. Its employee summary includes `id`, `fullName`, `employeeCode`, `department`, `designation`, and `active`. The response also includes `month`, `timeZone`, `days`, and `completedMs`. The sum of daily totals equals the monthly total. Within a day, `start` and `end` describe the allocated segment while `checkInAt` and `checkOutAt` preserve the original timestamps.

The `incompleteSessions` array identifies sessions without checkout that started before the selected month ends. Each entry includes `sessionId`, `checkInAt`, null `checkOutAt`, `status` (`OPEN` or `UNCLOSED` for inactive employees), and `startedBeforeMonth`. Daily rows show an unfinished session only on its start date when that date falls within the month. Earlier check-ins are visible only in the incomplete list for that month. Employee history retains its separate `activeSession` pointer.

`summary.daysWorked` counts dates with positive completed time. `summary.completedSessions` counts distinct closed session IDs represented by the daily rows, including zero-length rows. `summary.incompleteSessions` is the length of the incomplete list. An incomplete record shown in both views counts only once. With no relevant sessions, arrays are empty and durations and counts are zero.

## Validation and errors

- Accept strict JSON objects for writes, cap body sizes, validate IDs as 24 hex characters, validate dates as real months, require nonblank bounded fields and treat search as literal text. Phone numbers stay strings. Reject unknown fields, including role, timestamps or employeeId on self-service endpoints.
- Use safe response projections. All non-public responses and credential responses use Cache-Control: no-store. Never log passwords, cookies, tokens, hashes, request bodies containing credentials or database connection strings.
- Consistent envelope: `{"error":{"code":"ALREADY_CHECKED_IN","message":"You are already checked in."}}`. Optional field errors help forms. Return 400 invalid input, 401 absent or invalid session, 403 wrong role or PASSWORD_CHANGE_REQUIRED, 404 missing employee, 409 conflicting state or duplicate key, 429 throttled login and generic 500 unexpected failure.
- Return a generic authentication failure for invalid credentials and inactive accounts. Use 401 for a token belonging to a revoked or inactive account. On logout, 401 or user change, clear user-specific query caches.

## Authentication choices

1. Seed the first admin through an explicit one-time command. Read demo secrets from environment variables. Do not create a public setup endpoint, silently overwrite existing passwords or seed real personal data.
2. Generate a random temporary password on the server using Node’s secure random source. Show it once in a dismissible admin view without persistence in browser storage. Store only the bcrypt hash. Never offer a way to read it back. If recovery is added later, issue a fresh temporary value.
3. Validate password length in bytes before bcrypt. Reject values over 72 UTF-8 bytes rather than silently truncating them. Use a minimum of 15 characters for new passwords, permit spaces and require a different value. Start at bcrypt cost 12 and measure login time on the target host. Throttle repeated login attempts.
4. Use a short-lived signed JWT in a host-only HttpOnly cookie with SameSite=Lax, Path=/api and Secure in production. Set a finite lifetime, for example one hour. Do not put tokens in localStorage. Verify the allowed algorithm, signature, issuer, audience, expiry, subject and version before trusting the session. Use a maintained library.
5. Protect every browser write, including login, with an exact Origin check against the configured frontend origin and a required custom header. Require JSON and reject untrusted or missing Origin values. Keep cross-origin browser access disabled. Treat SameSite as an extra safeguard. Ensure proxy rules preserve the expected Origin.
6. Load current account state on every protected request. Reject inactive accounts and mismatched versions. Check mandatory password change before role authorization. The authenticated identity is the only source of ownership on /me routes.
7. On password replacement, verify current credentials and compare against the existing hash. Conditionally update the same active account at the expected version. Save a new hash, clear the flag and increment sessionVersion together. Issue a replacement cookie using the new version. Increment version on logout, which revokes all sessions for that user.
8. Keep actual secret values in ignored environment files. Document names only: MONGODB_URI, JWT_SECRET, APP_ORIGIN, PORT, NODE_ENV and the variables used by the explicit seed command. Keep frontend bundles free of secrets.

## Monthly calculation

Use UTC instants for storage. Construct the month start and next month start in Asia/Colombo. Use a tested zone-aware date library when implementing this rule. Use a half-open interval so an exact midnight checkout cannot add time to two days.

1. Scope by employeeId. Fetch closed sessions with checkInAt before the month end and checkOutAt after the month start. Retain a zero-length session exactly at the month start. For admin reports, also fetch any session that remains open and started before the month end.
2. For each closed session set start to the later of checkInAt and month start. Set end to the earlier of checkOutAt and month end.
3. Until start reaches end, choose the earlier of end and the next local midnight. Add the elapsed milliseconds to that local day. Continue from the cut point.
4. Sum unrounded daily values to obtain completedMs. Format only for display. Use a duration formatter, not a clock that wraps at 24 hours.

## Engineering references

- [MongoDB partial unique indexes](https://www.mongodb.com/docs/manual/core/index-partial/)
- [MongoDB atomic updates](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/)
- [OWASP authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- [OWASP REST security](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html)
- [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [OWASP CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [Vercel external rewrites](https://vercel.com/docs/routing/rewrites)

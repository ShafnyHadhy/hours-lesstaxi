# Hours

A Mini HR and attendance system for LessTaxi. Admins can create, search, view,
edit, and deactivate employees. Employees replace their temporary password
before using Today and Attendance History.

## Prerequisites

- Node.js 22.22.0 or newer (tested with 22.22.0)
- npm 10.9.4 or newer (tested with 10.9.4)
- MongoDB running locally or a MongoDB Atlas connection URI

## Local setup

Run all commands from the repository root:

```sh
npm ci
```

On a fresh checkout, copy the environment template into `api/.env`:

```powershell
Copy-Item .env.example api\.env
```

```sh
cp .env.example api/.env
```

The API loads `api/.env` relative to its own location when it starts. The
example uses `PORT=3001` and a local MongoDB URI. Edit `MONGODB_URI` in
`api/.env` if you use Atlas. Environment files are ignored by Git; never put
credentials in the web app or a `VITE_` variable.

The API requires a random 32-byte hex value in `JWT_SECRET`. This command fills
an empty `JWT_SECRET=` line in `api/.env` without displaying the value:

```sh
node -e "const fs=require('node:fs'), crypto=require('node:crypto'), file='api/.env'; const env=fs.readFileSync(file,'utf8'); fs.writeFileSync(file,env.replace(/^JWT_SECRET=[ \t]*(?=\r?$)/m,()=> 'JWT_SECRET='+crypto.randomBytes(32).toString('hex')));"
```

Use the exact browser origin in `APP_ORIGIN`. The default is
`http://127.0.0.1:5173`. `JWT_TTL_SECONDS` accepts 60–3600 seconds and defaults
to one hour. Production requires an HTTPS origin and sets Secure cookies.

## MongoDB Atlas

1. Create an Atlas project and cluster.
2. Create a database user (separate from your Atlas website login).
3. Add your development IP address under Network Access.
4. In Connect, choose Drivers and copy the Node.js connection URI.
5. Replace its password placeholder, URL-encoding special characters in the
   password, and set the URI as `MONGODB_URI` in `api/.env`.
6. Start the app and check `http://127.0.0.1:3001/api/ready`.

If the API reports a DNS lookup failure for a `mongodb+srv://` URI, check
the cluster hostname and whether your DNS resolver supports SRV and TXT
queries. On a network that permits public DNS, add
`MONGODB_DNS_SERVERS=1.1.1.1,8.8.8.8` to `api/.env` and restart the API.
This sets the Node resolver for the API process. You can also copy the
standard `mongodb://` connection string from Atlas to skip SRV discovery.

Keep `api/.env` private. With valid environment configuration, the API serves
liveness even when MongoDB is unavailable. Readiness returns 200 once MongoDB
is connected and user indexes have initialized.

## Create the first admin

Set `ADMIN_SEED_EMAIL`, `ADMIN_SEED_FULL_NAME`, and `ADMIN_SEED_PASSWORD`
in `api/.env`. Use a unique password of at least 15 characters and at most
72 UTF-8 bytes. With `MONGODB_URI` pointing to the intended database, run:

```sh
npm run seed:admin --workspace @hours/api
```

The seed command creates an admin for the normalized email. Repeating it
preserves the existing admin and password. It rejects an employee email.
Remove the seed password from `api/.env` after a successful run.

## Start the applications

```sh
npm run dev
```

- Web: <http://127.0.0.1:5173>
- API liveness: <http://127.0.0.1:3001/api/health>
- API readiness: <http://127.0.0.1:3001/api/ready>

Stop both development processes with Ctrl+C.

## Manage employees

Sign in as an admin and open the employee directory. Use **Add employee** to
create an account. Copy the generated temporary password from the confirmation
dialog and share it privately with the employee. The password is shown once
and the employee must replace it on first sign-in.

Search by a literal part of the employee's full name, filter by status, or
move through the result pages. An active profile can be edited. Employee codes
are fixed after creation. Deactivation preserves the record and revokes all of
the employee's sessions. Inactive profiles remain visible and read-only.

## Record attendance

Employees open **Today** to check in or check out and **History** to browse
their sessions by month. The server records check-in and checkout timestamps
in UTC. Dates and times on both screens use Asia/Colombo. Employees can
record multiple sessions each day. Breaks and open sessions contribute zero
to completed totals.

An open session stays available for checkout after local midnight. Today
shows its live elapsed time separately. History shows open sessions under
their start date. Completed overnight sessions are split at local midnight,
and a selected month includes only its overlapping time. Totals are summed
in milliseconds before display. Positive totals under a minute display as
`<1 min`.

Deactivation preserves attendance history, including an open session with no
checkout. The employee loses access and the unclosed time contributes zero
to completed totals.

## View admin attendance reports

Sign in as an admin and open **Attendance reports**. Search the paginated
directory for an active or inactive employee and select a month. An employee
profile’s **View attendance report** link preselects that employee. Expand a
day to compare the original check-in and checkout with the time allocated to
that day.

`GET /api/reports/attendance?employeeId=<objectId>&month=<YYYY-MM>` requires
an active admin session with password replacement completed. It returns the
employee summary, selected month, business timezone, completed milliseconds,
daily rows, incomplete sessions, and summary counts. Months span years 1000
through 9999. The page displays one employee and one month at a time.

Reports use Asia/Colombo calendar boundaries. Days worked count only dates
with positive completed time. Completed sessions count distinct closed
records represented in the month, once even when split across days.
Incomplete sessions count distinct records that still have no checkout and
started before the end of the selected month. Earlier check-ins appear in the
incomplete list without adding a day row. Active employees’ incomplete
sessions are **Open**, and inactive employees’ are **Unclosed**. Both
contribute zero to completed time. Reports are read-only and reflect the
current stored records, including any checkout recorded later.

## Checks

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm audit
npm run format:check
```

Use `npm run format` to format API, web, and root project files.

The auth suite exercises the real auth router with an in-memory user store.
The employee, attendance, and reporting suites start disposable MongoDB
processes on loopback. Each suite uses its own connection URI independently of
`api/.env`. The time and report tests use `docs/attendance-cases.json` to
check the approved examples. To verify the report in a browser, use a
disposable database, sign in as its seeded admin, and compare a fixture month
with the daily and monthly totals in that file.

On the first run, the integration suites download MongoDB 8.0.12 if needed. To
use an existing compatible `mongod` binary instead, set
`MONGOMS_SYSTEM_BINARY` to the absolute path of that executable before
running `npm test`. Each integration suite starts and stops its own instance.

## Planned for later sprints

Deployment is planned for a later sprint.

## Request and database flow

The browser calls relative `/api` URLs. Vite forwards them to Express at
`http://127.0.0.1:3001`. `GET /api/health` checks liveness and
`GET /api/ready` checks the database connection and user and attendance index
initialization. The browser restores its
session through `GET /api/auth/me` before rendering a protected page.

Login normalizes the email and verifies the password using bcrypt. Failed
login attempts are limited per client IP in the API process. Express
sets a host-only, HttpOnly, SameSite=Lax session cookie scoped to `/api`.
The JWT uses HS256 and carries the user ID, expiry, and session version.
The API reloads the active account and matches the version on each protected
request. Role checks use the current account. Browser writes must send the
exact trusted `Origin`, JSON, and `X-Hours-CSRF: 1`. The API uses only the
same-origin architecture.

Accounts with temporary passwords can identify themselves, replace their
password, or sign out. Password replacement updates the hash, clears the
restriction, and increments the session version in one database write before
issuing a replacement cookie. Signing out clears the cookie and revokes
sessions on **all** devices for that account.

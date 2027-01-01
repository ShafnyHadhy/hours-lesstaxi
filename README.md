# Hours

A Mini HR and attendance system foundation for LessTaxi. The current sprint
provides a React connectivity screen, an Express API, MongoDB readiness checks,
and the Tailwind CSS and shadcn/ui foundation.

## Prerequisites

- Node.js 22.22.0 or newer (tested with 22.22.0)
- npm 10.9.4 or newer (tested with 10.9.4)
- MongoDB running locally or a MongoDB Atlas connection URI

## Local setup

Run all commands from the repository root:

```sh
npm ci
```

The committed `.env.example` is a safe local template, not the API environment
file. Copy it into `api/.env`:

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

Do not commit or share `api/.env`. Without an available local database or
Atlas URI, the API still serves its liveness endpoint, while readiness returns 503. A live database connection must be verified separately.

## Start the applications

```sh
npm run dev
```

- Web: <http://127.0.0.1:5173>
- API liveness: <http://127.0.0.1:3001/api/health>
- API readiness: <http://127.0.0.1:3001/api/ready>

Stop both development processes with Ctrl+C.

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

## Working in this sprint

- The web screen checks API liveness and MongoDB readiness and offers a retry
  when either check fails.
- `GET /api/health` is a database-independent liveness check.
- `GET /api/ready` returns 200 when Mongoose is connected and 503 otherwise.
- Vitest and Supertest cover health, readiness, unknown routes, and malformed
  JSON.
- Tailwind CSS v4 and shadcn/ui are configured with green-and-white semantic
  design tokens.

## Planned for later sprints

Authentication, employee management, attendance, and reports are not
implemented. Database models and business queries, deployment, and production
Atlas connectivity verification are also pending.

## Request and database flow

The browser fetches the relative paths `/api/health` and `/api/ready`. Vite forwards them to
Express at `http://127.0.0.1:3001` without removing `/api`. Express returns the
health response independently of MongoDB. The separate `/api/ready` route
checks Mongoose's connection state without exposing infrastructure details.

# 💼 Gigs — Encrypted In-Memory Job Board

A lightweight, security-first job board built with Express 5. All job data lives exclusively in encrypted process memory using AES-256-GCM — nothing is ever written to disk. An admin token is generated fresh on every launch, printed to the console, and never stored.

---

## Table of Contents

- [Features](#features)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [How It Works](#how-it-works)
- [Admin Dashboard](#admin-dashboard)
- [API Reference](#api-reference)
- [Running Tests](#running-tests)
- [Configuration](#configuration)
- [Project Structure](#project-structure)
- [Troubleshooting](#troubleshooting)
- [FAQ](#faq)

---

## Features

- **Zero disk footprint** — no logs, no temp files, no database, no session files. Everything lives in RAM and disappears when the process stops.
- **AES-256-GCM encryption** — every job record is individually encrypted in memory with a key generated fresh on each launch.
- **One-time admin token** — a UUID printed to the server console is the only way to access admin functionality. It rotates automatically every time the server restarts.
- **Public job board** — a styled, searchable front-end for job seekers with keyword search and type filtering.
- **Admin console** — a protected dashboard to bulk-load jobs from JSON, delete individual listings, purge all data, and rotate encryption keys.
- **No external dependencies beyond Express and UUID** — custom cookie parser, custom auth middleware, custom encrypted store.
- **Full test suite** — unit and integration tests for every module.

---

## Prerequisites

- **Node.js 18 or newer** — Check with `node --version`
- **npm** — Comes with Node.js. Check with `npm --version`

That's it. No database, no Redis, no Docker required.

---

## Installation

### 1. Clone or download the project

Navigate into the project folder:

```bash
cd JobBoard
```

### 2. Install dependencies

```bash
npm install
```

This installs only two packages: `express` (v5) and `uuid`.

---

## Quick Start

### Start the server

```bash
node server.js
```

You'll see output like this:

```
  ▸ gigs. job board running on http://localhost:3000
  ▸ Admin dashboard:           http://localhost:3000/admin
  ▸ Public board:               http://localhost:3000

  ▸ Encryption:  AES-256-GCM (fresh key this launch)
  ▸ Disk writes: NONE — all data is in-memory only

  ╔════════════════════════════════════════════════════════════╗
  ║  🔐  ADMIN ACCESS TOKEN  (this launch only)              ║
  ║                                                            ║
  ║  a1b2c3d4-e5f6-7890-abcd-ef1234567890                ║
  ║                                                            ║
  ║  Paste this in the admin login prompt to authenticate.     ║
  ║  Token rotates on every restart — never stored on disk.    ║
  ╚════════════════════════════════════════════════════════════╝
```

### 3 things to do next

1. **Copy the admin token** from the console output — you need it to load jobs.
2. **Open** `http://localhost:3000/admin` in your browser, paste the token to log in, and load some job listings (you can paste JSON or use the bulk-load endpoint).
3. **Open** `http://localhost:3000` to see the public job board.

> **Important:** The token and all job data are lost when you stop the server. This is by design.

---

## How It Works

The security model is simple: trust nothing on disk, keep everything in encrypted RAM.

1. **On launch**, the crypto engine generates a random AES-256 key and a launch epoch timestamp. Both live only in process memory.
2. **When jobs are loaded**, each record is serialized to JSON, encrypted with AES-256-GCM (unique random IV per record), and stored in a `Map`.
3. **When jobs are read**, they're decrypted on the fly and sent to the client. Stale records (encrypted with a previous launch's key) are silently skipped.
4. **Admin authentication** uses a UUID token generated at startup and printed to the console. Logging in sets an `httpOnly`, `sameSite: strict` cookie that lasts 4 hours.
5. **When the process stops**, everything — keys, data, tokens — vanishes.

---

## Admin Dashboard

Navigate to `http://localhost:3000/admin` and paste the admin token shown in your server console.

From the dashboard you can:

- **Bulk-load jobs** — paste a JSON array of job objects
- **View all jobs** in the vault with encryption stats
- **Delete individual jobs** or purge the entire vault
- **Rotate encryption keys** — re-encrypts every record with a fresh key without downtime

### Loading jobs via the dashboard

Paste a JSON payload like this into the admin console's bulk-load form:

```json
{
  "jobs": [
    {
      "title": "Senior Node.js Developer",
      "company": "Acme Corp",
      "location": "Remote",
      "type": "full-time",
      "salary": "$120k–$160k",
      "description": "Build secure APIs and microservices for our platform.",
      "tags": ["node", "security", "api"]
    },
    {
      "title": "Frontend Designer",
      "company": "PixelCo",
      "location": "New York, NY",
      "type": "contract",
      "salary": "$80/hr",
      "description": "Design and implement responsive interfaces.",
      "tags": ["react", "css", "figma"]
    }
  ]
}
```

Each job object supports these fields:

| Field | Type | Required | Description |
|---|---|---|---|
| `title` | string | yes | Job title |
| `company` | string | yes | Company name |
| `location` | string | no | Location or "Remote" |
| `type` | string | no | e.g. `full-time`, `contract`, `freelance`, `part-time` |
| `salary` | string | no | Salary range or rate |
| `description` | string | no | Full job description |
| `tags` | string[] | no | Searchable tags/keywords |
| `id` | string | no | Custom ID (auto-generated UUID if omitted) |
| `postedAt` | string | no | ISO 8601 date (defaults to now) |

---

## API Reference

### Public endpoints (no auth required)

**List all jobs**
```
GET /api/jobs
```
Returns `{ count, jobs }`. Supports query parameters:
- `?q=keyword` — search across title, company, description, and tags
- `?type=full-time` — filter by job type

**Get a single job**
```
GET /api/jobs/:id
```

### Admin endpoints (token required)

All admin endpoints require one of:
- **Cookie:** `admin_token=<token>` (set automatically after login)
- **Header:** `X-Admin-Token: <token>`
- **Query:** `?token=<token>`

**Login**
```
POST /admin/api/login
Body: { "token": "<admin-token>" }
```
Sets an `httpOnly` session cookie valid for 4 hours.

**Bulk-load jobs**
```
POST /admin/api/jobs
Body: { "jobs": [ ... ] }
```

**Delete a single job**
```
DELETE /admin/api/jobs/:id
```

**Purge all jobs**
```
DELETE /admin/api/jobs
```

**Rotate encryption keys**
```
POST /admin/api/rotate-keys
```
Re-encrypts every record in the vault with a fresh AES-256 key.

**Vault stats**
```
GET /admin/api/stats
```
Returns job count, total loaded, last load time, and launch epoch.

---

## Running Tests

The project includes tests for every module. Tests use Jest:

```bash
# Install Jest (dev dependency)
npm install --save-dev jest

# Run all tests
npx jest

# Run a specific test file
npx jest __tests__/memstore.test.js

# Run with verbose output
npx jest --verbose
```

Test files cover:
- `engine.test.js` — encryption/decryption, key rotation, stale-key rejection
- `memstore.test.js` — CRUD operations, search, filtering, purge, re-encryption
- `auth.test.js` — token validation, middleware blocking, login cookie setting
- `cookie-parser.test.js` — header parsing, encoding, edge cases
- `routes.test.js` — full HTTP integration tests for public and admin endpoints

---

## Configuration

The server is configured through environment variables:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Port the server listens on |

Example:

```bash
PORT=8080 node server.js
```

Everything else (encryption keys, admin tokens) is generated automatically and cannot be configured — this is intentional.

---

## Project Structure

```
JobBoard/
├── server.js                    # Entry point — wires up Express and starts listening
├── package.json                 # Dependencies (express, uuid)
├── crypto/
│   └── engine.js                # AES-256-GCM encrypt/decrypt, key rotation
├── store/
│   └── memstore.js              # In-memory encrypted job vault (Map-based)
├── middleware/
│   ├── auth.js                  # Admin token generation, login handler, auth guard
│   └── cookie-parser.js         # Lightweight cookie parser (no npm dependency)
├── routes/
│   ├── public.js                # GET /api/jobs, GET /api/jobs/:id
│   └── admin.js                 # POST/DELETE jobs, key rotation, stats
├── views/
│   ├── public.html              # Public-facing job board UI
│   └── admin.html               # Admin console UI
└── __tests__/
    ├── engine.test.js
    ├── memstore.test.js
    ├── auth.test.js
    ├── cookie-parser.test.js
    └── routes.test.js
```

---

## Troubleshooting

### "Cannot find module 'express'"

You haven't installed dependencies yet. Run `npm install` from inside the `JobBoard` folder.

### The server starts but the public board is empty

The board starts with zero jobs — that's expected. You need to load jobs through the admin dashboard or the admin API first. See the [Admin Dashboard](#admin-dashboard) section.

### "Unauthorized" / 401 when accessing admin endpoints

The admin token is printed to the server console when it starts. Each time you restart the server, a new token is generated — old tokens won't work. Check the console output and copy the current token.

If your session cookie has expired (after 4 hours), log in again at `/admin` with the current token.

### I restarted the server and all my jobs are gone

This is the intended behavior. All data lives in encrypted process memory and is destroyed when the process ends. If you need persistence, keep your job data in a JSON file and re-load it via the admin API after each restart. For example:

```bash
# Start the server
node server.js

# In another terminal, load jobs from a file
curl -X POST http://localhost:3000/admin/api/jobs \
  -H "Content-Type: application/json" \
  -H "X-Admin-Token: <your-token>" \
  -d @my_jobs.json
```

### Port 3000 is already in use

Another process is using port 3000. Either stop it or run on a different port:

```bash
PORT=8080 node server.js
```

### Search returns no results

Search is case-insensitive and matches against title, company, description, and tags. Make sure the keyword you're searching for actually appears in one of those fields. The `?type=` filter is separate from the `?q=` search — they can't be combined in a single request.

### "STALE_KEY" errors in the console

This means the server found records encrypted with a previous launch's key. This can happen if something is referencing old in-memory data after a key rotation. It's handled gracefully — stale records are silently skipped. A fresh server start resolves this.

### Tests fail with "Cannot find module 'jest'"

Jest isn't listed in the project's dependencies. Install it as a dev dependency:

```bash
npm install --save-dev jest
```

Then run tests with `npx jest`.

---

## FAQ

**Q: Why no database?**
A: The design philosophy is zero-disk-footprint. All data lives in encrypted memory and vanishes when the process stops. This makes it useful for temporary job boards, demos, internal tools, or situations where you don't want data persisting on the host machine.

**Q: Is this production-ready?**
A: It works well for internal use, small teams, and demos. For a production public job board with persistent data, you'd want to add a database, file-based session storage, rate limiting, and HTTPS termination (via a reverse proxy like nginx or Caddy).

**Q: Can I add persistent storage?**
A: Yes. The `store/memstore.js` module has a clean interface (`loadJobs`, `getAllJobs`, `getJob`, `deleteJob`, etc.). You could swap the in-memory `Map` for a database-backed store without changing any route logic.

**Q: How do I deploy this?**
A: Any Node.js hosting works. Set the `PORT` environment variable if your host requires a specific port. Run with `node server.js`. Remember that data is lost on restarts, so use a process manager like PM2 to keep it running, and automate job loading on startup if needed.

**Q: Can multiple admins use it at the same time?**
A: Yes. The admin token is shared — anyone who has it can authenticate. The session cookie is per-browser, but all authenticated admins share the same vault.

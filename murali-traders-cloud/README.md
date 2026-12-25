# Murali Traders Cloud — SaaS Administration, Software Licensing & Telemetry Platform

A complete, production-ready SaaS administration platform, remote license key generator, 10-day trial engine, subscription monitoring system, hardware device slot controller, and desktop telemetry authorization platform built for **Murali Traders Business Management System**.

> [!IMPORTANT]
> **Complete Desktop Application & Business Data Isolation**:
> - This cloud platform is completely separate from the Electron desktop billing application.
> - **Zero Business Data Policy**: No invoice records, customer/supplier masters, inventory, purchase records, GST reports, SQLite database files, or `.mtdata` portable backup files are ever stored in the cloud database.
> - The cloud database exclusively holds minimal software licensing, activation, hardware device fingerprints, and telemetry ping records.

---

## 🚀 Key Features

1. **Software Customer Management**: Register customers, assign plan codes, and toggle account states (ACTIVE, SUSPENDED, DEACTIVATED).
2. **Cryptographic License Key Generator**: Generates secure `MT-XXXX-XXXX-XXXX-XXXX` activation keys with device slot enforcement.
3. **10-Day Free Trial Engine**: Automatic trial issuance for new hardware fingerprints with remaining day tracking.
4. **Subscription Expiry Monitoring**: Alert banners for 30-day and 7-day plan expirations with 1-click renewal.
5. **Hardware Device Slot Enforcement**: Unique device fingerprint tracking, maximum device limit checks, and remote hardware block/unblock.
6. **Dynamic Online/Offline Telemetry**: Dynamic 30-minute status computation based on 15-minute desktop heartbeat pings.
7. **Security & Audit Logging**: Password hashing with bcrypt, HTTP-Only JWT session cookies, Zod schema validation, and complete admin audit trail.
8. **Secure Desktop APIs**: Endpoints (`/api/desktop/activate`, `/validate`, `/heartbeat`, `/deactivate`, `/trial`, `/status`) for future Electron app integration.

---

## 🛠️ Technology Stack

- **Framework**: vinext (Next.js-compatible App Router on Vite)
- **Language**: TypeScript
- **Styling**: Tailwind CSS v4 + Enterprise Dark Mode System
- **Database**: Neon PostgreSQL Serverless (`@neondatabase/serverless`)
- **ORM**: Drizzle ORM + `drizzle-kit`
- **Validation**: Zod
- **Authentication**: Admin credentials, bcrypt, JWT with `jose`
- **Testing**: Vitest automated unit & integration test suite
- **CI/CD**: GitHub Actions (`.github/workflows/ci.yml`)

---

## 📦 System Architecture

```
+-------------------------------------------------------------+
|             ELECTRON DESKTOP BILLING APP                   |
|  (Stores Invoices, Products, Customers locally in SQLite)   |
+-------------------------------------------------------------+
                              |
       Telemetry, Licensing & Heartbeats ONLY (HTTPS)
                              v
+-------------------------------------------------------------+
|            MURALI TRADERS CLOUD SAAS PLATFORM               |
|                    (Next.js App Router)                     |
|                                                             |
|   +-------------------+    +----------------------------+   |
|   | /api/desktop/*    |    | Admin Dashboard UI         |   |
|   | (Desktop Endpoints|    | (Customer/License/Devices)  |   |
|   +-------------------+    +----------------------------+   |
+-------------------------------------------------------------+
                              |
                     Serverless HTTP Driver
                              v
+-------------------------------------------------------------+
|                   NEON POSTGRESQL DATABASE                  |
|   - admin_users                                             |
|   - software_users                                          |
|   - subscriptions                                           |
|   - licenses                                                |
|   - devices                                                 |
|   - activations                                             |
|   - heartbeats                                              |
|   - audit_logs                                              |
+-------------------------------------------------------------+
```

---

## 💻 Local Development Setup

### 1. Prerequisites
- Node.js v20+
- npm v10+

### 2. Environment Variables Setup
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

Configure `.env.local` using your own values:
```env
DATABASE_URL="postgresql://user:password@ep-sample-123456.us-east-1.aws.neon.tech/neondb?sslmode=require"
ADMIN_INITIAL_EMAIL="admin@muralitraders.com"
ADMIN_INITIAL_USERNAME="admin"
ADMIN_INITIAL_PASSWORD="replace-with-a-strong-initial-password"
AUTH_SECRET="your_32_byte_secret_key"
NEXT_PUBLIC_APP_NAME="Murali Traders Cloud"
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Database Migrations & Seed Admin
```bash
npm run db:push
npm run init-admin
```

### 5. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🧪 Verification & Testing

Run the automated test suite:
```bash
npm run test
```

Run TypeScript and Lint checks:
```bash
npm run typecheck
npm run lint
```

Build production bundle:
```bash
npm run build
```

---

## 📡 Desktop API Reference

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/desktop/trial` | `POST` | Register 10-day trial for new device fingerprint |
| `/api/desktop/activate` | `POST` | Validate key, check device limits, register device |
| `/api/desktop/validate` | `POST` | Validate license status during desktop startup |
| `/api/desktop/heartbeat` | `POST` | Update device `last_seen_at`, IP, and ONLINE status |
| `/api/desktop/deactivate` | `POST` | Deactivate device and release license slot |
| `/api/desktop/status` | `GET` | API health check |

---

## 🌩️ Deployment to Cloudflare Workers

This project uses vinext's native Cloudflare Workers deployment. The checked-in
`wrangler.jsonc` references the existing `VINEXT_KV_CACHE` namespace for
persistent ISR/data caching. Image optimization is left unconfigured because
the application does not currently use `next/image`.

Set production secrets interactively; do not put secret values in
`wrangler.jsonc`, `.env.example`, or shell command history:

```bash
npx wrangler secret put DATABASE_URL
npx wrangler secret put AUTH_SECRET
npx wrangler secret put ADMIN_INITIAL_EMAIL
npx wrangler secret put ADMIN_INITIAL_USERNAME
npx wrangler secret put ADMIN_INITIAL_PASSWORD
```

Validate and deploy:

```bash
npm run cloudflare:check
npm run cloudflare:build
npm run deploy:vinext
```

For a preview deployment:

```bash
npm run deploy:vinext:preview
```

After changing bindings in `wrangler.jsonc`, regenerate local Worker types:

```bash
npx wrangler types worker-configuration.d.ts --config wrangler.jsonc
```

The database connection remains Neon PostgreSQL; Cloudflare Workers connects
through the existing Neon HTTP driver. Rotate any database, admin, or JWT
credentials that were previously committed to a repository or shared.

## 🚀 Deployment to Vercel

1. Push code to a private GitHub repository.
2. Import project into Vercel.
3. Add Environment Variables:
   - `DATABASE_URL`
   - `AUTH_SECRET`
   - `ADMIN_INITIAL_EMAIL`
   - `ADMIN_INITIAL_USERNAME`
   - `ADMIN_INITIAL_PASSWORD`
4. Deploy!

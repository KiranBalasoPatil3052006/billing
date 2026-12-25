# Architecture & Security Specification

## System Overview

```
+-----------------------------------------------------------------------+
|              MURALI TRADERS ELECTRON DESKTOP APP                     |
|  (Local SQLite DB - All Invoices, Customers, Inventory, Data local)   |
+-----------------------------------------------------------------------+
                                   |
           Telemetry, Licensing & Heartbeats ONLY (HTTPS)
                                   v
+-----------------------------------------------------------------------+
|             MURALI TRADERS CLOUD SAAS PLATFORM (Next.js)              |
|                   (Vercel Serverless Runtime)                         |
|                                                                       |
|   +-------------------+    +--------------------+  +--------------+   |
|   | /api/desktop/*    |    | /api/admin/*       |  | Web Admin UI |   |
|   | (Desktop Telemetry|    | (Management APIs)  |  | Dashboard    |   |
|   +-------------------+    +--------------------+  +--------------+   |
+-----------------------------------------------------------------------+
                                   |
                        Serverless Pool Client
                                   v
+-----------------------------------------------------------------------+
|                        NEON POSTGRESQL DATABASE                       |
|   - admin_users                                                       |
|   - software_users (SaaS Account metadata ONLY)                       |
|   - subscriptions                                                     |
|   - licenses                                                          |
|   - devices                                                           |
|   - activations                                                       |
|   - heartbeats                                                        |
|   - audit_logs                                                        |
+-----------------------------------------------------------------------+
```

---

## Core Privacy Guarantee: Zero Business Data Policy

The cloud platform **never** receives, stores, processes, or logs any end-user business transactions or client records.

### Strictly Excluded Data (Stays on Desktop Local SQLite):
- ❌ Invoice records & generated PDFs
- ❌ Customer & Supplier Master Data
- ❌ Product Inventory, Stock, & Pricing
- ❌ Purchase Orders & Purchase Invoices
- ❌ Accounting Ledgers & GST Reports
- ❌ Financial Reports & Profit/Loss statements
- ❌ SQLite Database Files (`.sqlite`, `.db`)
- ❌ Portable Data Backups (`.mtdata`)

### Allowed Cloud Data (Licensing Telemetry Only):
- ✅ Software Customer Account Info (Name, Email, Phone, Company Name)
- ✅ Account & License Status (ACTIVE, SUSPENDED, DEACTIVATED, REVOKED, EXPIRED)
- ✅ Subscription Type & Validity Dates (TRIAL, MONTHLY, QUARTERLY, YEARLY, LIFETIME)
- ✅ License Activation Keys (`MT-XXXX-XXXX-XXXX-XXXX`)
- ✅ Device Hardware Fingerprints & Device Names
- ✅ OS Name, OS Version, & Desktop Application Version
- ✅ Client Request IP Address (Extracted from Proxy Headers safely)
- ✅ Telemetry Heartbeats & Online Status (30-minute activity window)
- ✅ Administrative Audit Log entries

---

## Data Schema & Relationships

```
admin_users (SaaS Owners/Support Staff)
      │
      └── logs actions to ──> audit_logs

software_users (Customers)
      │
      ├── 1 : N ──> subscriptions
      │
      ├── 1 : N ──> licenses
      │                │
      │                ├── 1 : N ──> devices
      │                │                │
      │                │                └── 1 : N ──> heartbeats
      │                │
      │                └── 1 : N ──> activations
```

---

## Licensing & Trial Mechanics

### 1. 10-Day Free Trial Engine
- Automatically triggers when an unregistered device fingerprint contacts `/api/desktop/trial`.
- Checks database to prevent duplicate trial issuance for previously seen device fingerprints.
- Generates a 10-day `TRIAL` subscription and 1-device `TRIAL` license.
- Returns trial validity parameters to the desktop app.
- Upon expiration (`TRIAL_EXPIRED`), normal application workflows lock while retaining full access to data export (`.mtdata`), database backups, and re-activation.

### 2. Device Fingerprint & Slot Control
- Each customer license specifies a maximum device count (`max_devices`).
- Active devices map to `activations`. When limit is reached, activation requests for new devices are rejected (`DEVICE_LIMIT_REACHED`).
- Admins can remotely revoke activations or block offending device fingerprints.

### 3. Heartbeat & Online Status Monitoring
- Desktop app sends lightweight heartbeat every 15 minutes to `/api/desktop/heartbeat`.
- Updates `last_seen_at` timestamp and IP address.
- Devices with `last_seen_at` within the last 30 minutes are dynamically flagged `ONLINE`; otherwise `OFFLINE`.

---

## Security Model

1. **Zod Input Validation**: Every request payload is strictly parsed and validated before DB execution.
2. **Password Security**: Admin user passwords are hashed using `bcrypt` (10 rounds).
3. **Session Cookies**: Admin login sets an `HTTP-Only`, `SameSite=Lax`, `Secure` JWT cookie (`murali_cloud_session`).
4. **Vercel Serverless Ready**: Connection pooling managed natively via Neon Database serverless HTTP driver.

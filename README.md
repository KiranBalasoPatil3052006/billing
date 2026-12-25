# billing

This repository contains both projects:

- `billing software/` — Offline-first desktop billing, inventory, purchasing, and accounting app (Electron, React, TypeScript, Vite, Tailwind CSS, SQLite `better-sqlite3`).
- `murali-traders-cloud/` — Companion cloud licensing, device activation, heartbeat, and admin dashboard platform (Next.js / Vinext, Drizzle, Neon PostgreSQL).

## Setup

Install dependencies inside each folder (excluded from git; restored via lockfiles):

```bash
cd "billing software"
npm install
```

```bash
cd "murali-traders-cloud"
npm install
```

Copy `murali-traders-cloud/.env.example` to `murali-traders-cloud/.env.local` and configure local credentials (`.env.local` is intentionally excluded from git).

# Setup & Installation Guide

This repository contains two projects:

- `billing software/` — Offline-first desktop billing, inventory, purchasing, and accounting app (Electron + React + TypeScript + Vite + Tailwind CSS + SQLite `better-sqlite3`).
- `murali-traders-cloud/` — Companion cloud licensing, device activation, heartbeat, and admin dashboard platform (Next.js / Vinext + Drizzle ORM + Neon PostgreSQL + Cloudflare Workers config).

---

## Prerequisites

Install these tools first:

- **Git** and **Git LFS** (required for binary assets such as `.ico`, `.png`, `.xlsx` in `billing software/assets/`)
- **Node.js 22 LTS or newer** (includes `npm`) — check with `node -v` and `npm -v`
- **Neon PostgreSQL database** *(only needed if you run or test `murali-traders-cloud/`)*

> **Note:** `billing software/` runs fully offline with its local SQLite database — you do **not** need `murali-traders-cloud/` or PostgreSQL to run the desktop billing app.

---

## Quick Automated Setup (Recommended)

After cloning the repo, run the setup script from the repository root:

### Windows (PowerShell)
```powershell
git lfs pull
.\setup.ps1
```

To skip the cloud project (desktop only):
```powershell
.\setup.ps1 -SkipCloud
```

To run typecheck/build checks after installing:
```powershell
.\setup.ps1 -Verify
```

### macOS / Linux (Bash)
```bash
git lfs pull
chmod +x setup.sh
./setup.sh
```

To skip the cloud project (desktop only):
```bash
./setup.sh --skip-cloud
```

To run typecheck/build checks after installing:
```bash
./setup.sh --verify
```

The script automatically:
1. Checks that `node`, `npm`, and `git-lfs` are installed (and warns if missing).
2. Pulls Git LFS binary assets (`git lfs pull`).
3. Installs all dependencies cleanly via `npm ci` (falling back to `npm install`) in:
   - `billing software/` (also downloads the Electron binary via `postinstall`)
   - `murali-traders-cloud/`
4. Copies `murali-traders-cloud/.env.example` to `murali-traders-cloud/.env.local` if it does not already exist (without overwriting existing credentials).

---

## Manual Setup

### 1. Pull Git LFS Assets
```bash
git lfs install
git lfs pull
```

### 2. Desktop App (`billing software/`)
```bash
cd "billing software"
npm ci
```

Verify installation:
```bash
npm run typecheck
npm test
npm run build
npm run desktop:smoke
```

Run in development mode (**two terminals**):
- **Terminal 1** (Vite dev server on `http://127.0.0.1:8443`):
  ```bash
  cd "billing software"
  npm run dev
  ```
- **Terminal 2** (Electron desktop window):
  ```bash
  cd "billing software"
  npm run desktop:dev
  ```

Build a Windows installer (`.exe` written to `billing software/release/`):
```bash
cd "billing software"
npm run desktop:build
```

Local SQLite database path on Windows:
```text
%APPDATA%\Murali Traders\data\murali-traders.sqlite
```

### 3. Cloud Licensing Dashboard (`murali-traders-cloud/`)
```bash
cd murali-traders-cloud
npm ci
```

Create your local environment file:
- **PowerShell:** `Copy-Item .env.example .env.local`
- **Bash:** `cp .env.example .env.local`

Edit `murali-traders-cloud/.env.local` with your own values (never commit `.env.local`):

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Neon PostgreSQL connection string |
| `TEST_DATABASE_URL` | Separate test database URL (never point to production) |
| `ADMIN_INITIAL_EMAIL` | Email for the first super-admin account |
| `ADMIN_INITIAL_USERNAME` | Username for the first super-admin account |
| `ADMIN_INITIAL_PASSWORD` | Strong initial password for the first admin |
| `AUTH_SECRET` | Random secret string (32+ characters) for session JWT signing |
| `NEXT_PUBLIC_APP_NAME` | Display name (`Murali Traders Cloud`) |
| `NEXT_PUBLIC_APP_URL` | Local/deployed URL (e.g., `http://localhost:3000`) |

Push the database schema and create the initial admin user:
```bash
npm run db:push
npm run init-admin
```

Run in development mode:
```bash
npm run dev
# or on port 3001:
npm run dev:vinext
```

Verify installation:
```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## Troubleshooting

- **Electron window opens blank or fails to load in dev mode:** Make sure Terminal 1 (`npm run dev`) is already running on port `8443` before running `npm run desktop:dev`.
- **Icons or sample Excel file (`Murali_Traders_Product_List.xlsx`) look tiny/corrupt:** Run `git lfs pull` to download the real binary files.
- **Native `better-sqlite3` error after changing Node/Electron versions:** Delete `billing software/node_modules` and re-run `npm ci` inside `billing software/`.
- **PowerShell blocks `.\setup.ps1`:** Run with:
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\setup.ps1
  ```
- **Cloud app fails to connect to DB:** Verify `DATABASE_URL` in `murali-traders-cloud/.env.local` is valid and reachable, then run `npm run db:push`.

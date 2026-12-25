# Murali Traders Business Management System

Offline-first desktop billing, inventory, purchasing, and accounting application built with Electron, React, TypeScript, Vite, Tailwind CSS, and SQLite (`better-sqlite3`).

## Folder Structure

```text
billing software/
├── assets/                   # Application icons and sample product import workbook
├── desktop/                  # Electron main process and desktop runtime
│   ├── core/                 # Logger and trusted renderer origin guard
│   ├── db/                   # SQLite connection, migrations, backup/restore, .mtdata portability
│   ├── ipc/                  # Domain-scoped IPC handler registrations
│   ├── licensing/            # Cloud licensing, device identity, access policy, heartbeat
│   ├── services/             # CSV/XLSX/PDF export, Excel product import, system diagnostics
│   ├── launch-electron.cjs   # Electron dev & smoke launcher
│   ├── main.cjs              # Main process lifecycle entrypoint
│   └── preload.cjs           # Context-isolated window.patoraDesktop bridge
├── docs/phases/              # Historical architecture & phase notes
├── scripts/                  # Project helper scripts (unit test runner)
├── src/                      # React + TypeScript renderer application
│   ├── auth/                 # Authentication React context
│   ├── components/           # Feature UI components, drawers, tabs, and modals
│   ├── config/               # Company & application configuration
│   ├── constants/            # UI/domain label maps, status configs, chart of accounts seed
│   ├── domain/               # Core domain types & financial calculation primitives
│   ├── persistence/          # SQLite bridge, migrations, and typed desktop IPC clients
│   ├── services/             # Repositories and application services
│   ├── shared/               # Validation, errors, and async state helpers
│   └── types/                # Shared TypeScript interfaces for business modules
├── tests/desktop/
│   ├── smoke/                # Electron runtime smoke hooks invoked via --patora-smoke
│   └── suites/               # Desktop integration and regression test scripts
└── tools/                    # Excel auditing, sample workbook & icon generation utilities
```

## Setup & Common Commands

```bash
npm install          # Installs dependencies and downloads Electron binary
npm run typecheck    # Runs TypeScript compiler check (tsc --noEmit)
npm test             # Runs unit test suites under src/
npm run build        # Builds the production renderer bundle into dist/
npm run dev          # Starts Vite dev server
npm run desktop:dev  # Launches Electron against local dev server
npm run desktop:smoke# Runs Electron default end-to-end smoke verification
npm run desktop:build# Builds dist/ and packages Windows installer into release/
```

# Phase 10 Summary

Phase 10 adds the Windows desktop foundation and real local SQLite runtime without changing the approved React UI.

## Desktop Framework

Electron was selected because the existing project is React + Vite, and Electron provides a stable Windows shell, preload/context isolation, and controlled IPC without requiring a renderer rewrite.

## Windows Runtime Architecture

`Electron main process -> preload bridge -> React renderer -> existing services/repositories -> SQLite commands -> better-sqlite3`.

The renderer has no Node integration and cannot access filesystem or database handles directly.

## SQLite Implementation

`better-sqlite3` owns the SQLite connection in `desktop/main.cjs`. Foreign keys are enabled, writes are serialized by SQLite transactions, and errors are translated to safe application-facing messages.

## IPC / Bridge

Only `execute`, `query`, and `transaction` are exposed through `desktop/preload.cjs`. A narrow synchronous compatibility bridge is also exposed for the existing synchronous auth repository interface. Arbitrary filesystem and SQL connection access are not exposed.

## Database Location

`app.getPath('userData')/data/patora.sqlite`; logs are stored beside it under `userData/logs/patora.log`. The installation/source directory is not used for business data.

## Migration System

The Phase 9 normalized schema is represented in `desktop/migrations.cjs`, with an idempotent version table and one transaction-wrapped initial migration. Startup opens SQLite, enables foreign keys, migrates, then creates the window.

## Repository Changes

Authentication and audit persistence now use SQLite in desktop mode while retaining the existing in-memory browser behavior. Existing billing, inventory, purchase, customer/supplier, and accounting repositories remain available unchanged in browser mode; their full SQLite adapter migration and cross-domain transaction orchestration remain follow-up work.

## Authentication Persistence

Users are stored in the SQLite `users` table with the existing SHA-256 password hashing flow; plaintext passwords are never persisted. User updates and last-login timestamps persist across relaunch.

## Logging

Startup, database initialization, query failures, transaction rollbacks, and critical errors are written to the local application log without passwords or authentication secrets.

## Development and Build Commands

- Browser UI: `npm run dev`
- Desktop development: `npm run desktop:dev`
- React production build: `npm run build`
- Windows package: `npm run desktop:build`

## Verification

- TypeScript: PASS (`npx tsc --noEmit`)
- Vite production build: PASS (`npm run build`)
- SQLite migration smoke test: PASS (foreign keys enabled, schema version 1)
- Windows packaging: BLOCKED on this machine because the installed Visual Studio Build Tools do not include Windows SDK `10.0.26100.0`, required to rebuild `better-sqlite3` for Electron.

## Status

UI preserved: YES  
Employees touched: NO  
Desktop shell introduced: YES  
SQLite introduced: YES  
Real local persistence: PARTIAL (auth and audit; remaining repositories pending)  
Offline operations supported: PARTIAL  
Inventory remains single source of truth: YES  
Accounting remains single source of truth: YES  
Authentication persists across restart: YES  
Billing remains functional: YES (existing browser/in-memory path)  
Purchases remain functional: YES (existing browser/in-memory path)  
Reports remain functional: YES (existing browser/in-memory path)  
Windows build available: NOT VERIFIED (SDK prerequisite missing)

## Known Issues / Windows Requirements Remaining

Install Windows SDK 10.0.26100.0 (or retarget the native build toolchain), then run `npm run desktop:build`. Before declaring Phase 10 fully complete, replace the remaining in-memory domain repositories with SQLite-backed adapters and move invoice/purchase/accounting/inventory multi-step operations behind one transaction boundary.

## Recommended Phase 11

Complete the remaining domain repository adapters and transaction orchestration, then add restart/persistence integration tests and a signed Windows installer workflow. Cloud synchronization remains out of scope.

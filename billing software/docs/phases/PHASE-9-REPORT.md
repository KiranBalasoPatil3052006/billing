# Phase 9 — Local SQLite Database + Offline-First Architecture

## Finding

The current project is a browser-only React + Vite application. It has no Electron, Tauri, or other trusted desktop process, so browser code cannot safely open a Windows SQLite file. No fake SQLite adapter, IndexedDB fallback, localStorage session, network API, or cloud database was introduced.

## Safe work completed

- Added a versioned migration manifest in `src/persistence/migrations.ts`.
- Added a narrow desktop-only SQLite bridge contract and startup migration runner in `src/persistence/database.ts`.
- Added runtime detection (`browser` vs `desktop-sqlite`) and a clear `DatabaseUnavailableError`.
- Preserved all existing service interfaces, repository interfaces, UI components, styling, and in-memory behavior.
- Defined normalized tables for the existing domains: users/roles/permissions/audit, customers, suppliers, products/categories/stock movements, invoices/items/payments, purchases/items, accounts, journal entries/lines, expenses, and customer/supplier payments.
- Added foreign keys, uniqueness constraints, and justified indexes to the initial migration.

## Repository inventory

| Repository | Current storage | Service boundary | SQLite target |
| --- | --- | --- | --- |
| Billing | In-memory | Billing Service | `invoices`, `invoice_items`, `invoice_payments` |
| Inventory | In-memory | Inventory Service | `products`, `categories`, `stock_movements` |
| Purchases | In-memory | Purchase Service | `purchases`, `purchase_items`, `supplier_payments` |
| Customers | In-memory | Customer Service | `customers` |
| Suppliers | In-memory | Supplier Service | `suppliers` |
| Accounting | In-memory | Accounting Service | `accounts`, `journal_entries`, `journal_entry_lines`, `expenses` |
| Reports | Derived from services | Report Service | No report database |
| Auth | In-memory | Auth Service | `users`, `roles`, `permissions`, `role_permissions` |
| Audit | In-memory | Audit Service | `audit_logs` |

## Remaining desktop work

The Windows shell must expose `window.patoraDesktop.sqlite` from a preload/IPC boundary. That trusted process should own the SQLite file, enable foreign keys, serialize writes, run `initializeDatabase()` during startup, translate SQLite errors into application errors, and provide transactional repository implementations behind the existing interfaces. The shell should use a native SQLite driver appropriate for its chosen desktop stack. Persistent secure sessions should be handled by that shell; this browser build intentionally keeps sessions in memory.

## Required status

- UI preserved: YES
- Employees touched: NO
- Database introduced: NO (contract and migration manifest only)
- SQLite introduced: NO (runtime bridge not present)
- Offline operations supported: NO (existing in-memory state still resets on reload)
- Inventory remains single source of truth: YES
- Accounting remains single source of truth: YES
- Authentication persists across restart: NO
- Billing remains functional: YES
- Purchases remain functional: YES
- Reports remain functional: YES

Phase 10 recommendation: introduce the Windows desktop shell and preload IPC bridge, then replace repository implementations one domain at a time with SQLite-backed adapters and transaction-aware application services.

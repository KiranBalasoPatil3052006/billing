# billing

This repository contains both projects:

- `billing software/` — Offline-first desktop billing, inventory, purchasing, and accounting app (Electron, React, TypeScript, Vite, Tailwind CSS, SQLite `better-sqlite3`).
- `murali-traders-cloud/` — Companion cloud licensing, device activation, heartbeat, and admin dashboard platform (Next.js / Vinext, Drizzle, Neon PostgreSQL).

## Setup & Installation

See **[SETUP.md](./SETUP.md)** for full instructions, or run one of the automated setup scripts from the repository root:

- **Windows (PowerShell):** `.\setup.ps1` (supports `-SkipDesktop`, `-SkipCloud`, `-Verify`)
- **macOS / Linux (Bash):** `chmod +x setup.sh && ./setup.sh` (supports `--skip-desktop`, `--skip-cloud`, `--verify`)

Dependencies (`node_modules/`) and `murali-traders-cloud/.env.local` are intentionally excluded from git and restored during setup.

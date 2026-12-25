/**
 * Versioned SQLite migrations reference synced with desktop/db/migrations.cjs.
 *
 * The desktop main process owns the SQLite connection and executes migrations.
 */
export interface Migration {
  version: number
  name: string
  statements: string[]
}

export const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial-business-schema',
    statements: [
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE,
        display_name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        password_hash TEXT NOT NULL, role TEXT NOT NULL, status TEXT NOT NULL,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_login TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS roles (
        name TEXT PRIMARY KEY, created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS permissions (
        name TEXT PRIMARY KEY
      )`,
      `CREATE TABLE IF NOT EXISTS role_permissions (
        role_name TEXT NOT NULL REFERENCES roles(name) ON DELETE CASCADE,
        permission_name TEXT NOT NULL REFERENCES permissions(name) ON DELETE CASCADE,
        PRIMARY KEY (role_name, permission_name)
      )`,
      `CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY, event TEXT NOT NULL, actor_id TEXT REFERENCES users(id),
        entity_id TEXT, metadata_json TEXT, occurred_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, contact TEXT NOT NULL, phone TEXT NOT NULL,
        alt_phone TEXT, email TEXT, address TEXT NOT NULL, city TEXT NOT NULL,
        state TEXT NOT NULL, pincode TEXT NOT NULL, gstin TEXT, pan TEXT,
        category TEXT NOT NULL, status TEXT NOT NULL, credit_limit REAL NOT NULL DEFAULT 0,
        since TEXT NOT NULL, last_transaction TEXT, payment_terms TEXT,
        notes TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS suppliers (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, contact TEXT NOT NULL, phone TEXT NOT NULL,
        alt_phone TEXT, email TEXT, address TEXT NOT NULL, city TEXT NOT NULL,
        state TEXT NOT NULL, pincode TEXT NOT NULL, gstin TEXT, pan TEXT,
        category TEXT NOT NULL, status TEXT NOT NULL, credit_limit REAL NOT NULL DEFAULT 0,
        since TEXT NOT NULL, last_transaction TEXT, payment_terms TEXT,
        notes TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE
      )`,
      `CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, sku TEXT NOT NULL COLLATE NOCASE UNIQUE,
        brand TEXT NOT NULL, category TEXT NOT NULL, unit TEXT NOT NULL,
        purchase_rate REAL NOT NULL, selling_rate REAL NOT NULL, mrp REAL NOT NULL,
        gst_pct REAL NOT NULL, stock REAL NOT NULL DEFAULT 0, min_stock REAL NOT NULL,
        max_stock REAL NOT NULL, location TEXT NOT NULL, supplier TEXT NOT NULL,
        description TEXT, status TEXT NOT NULL, last_updated TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS stock_movements (
        id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id),
        quantity REAL NOT NULL, movement_type TEXT NOT NULL, reference TEXT,
        reason TEXT, occurred_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS invoices (
        id TEXT PRIMARY KEY, customer_id TEXT REFERENCES customers(id), customer_name TEXT NOT NULL,
        phone TEXT NOT NULL, address TEXT NOT NULL, gstin TEXT NOT NULL, invoice_date TEXT NOT NULL,
        due_date TEXT NOT NULL, status TEXT NOT NULL, subtotal REAL NOT NULL,
        gst_amount REAL NOT NULL, discount REAL NOT NULL, total REAL NOT NULL,
        paid REAL NOT NULL DEFAULT 0, balance REAL NOT NULL, payment_mode TEXT NOT NULL,
        notes TEXT NOT NULL, created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS invoice_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT, invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
        product_id TEXT REFERENCES products(id), description TEXT NOT NULL, qty REAL NOT NULL,
        rate REAL NOT NULL, gst_pct REAL NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS invoice_payments (
        id TEXT PRIMARY KEY, invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
        amount REAL NOT NULL, mode TEXT NOT NULL, payment_date TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS purchases (
        id TEXT PRIMARY KEY, supplier_id TEXT REFERENCES suppliers(id), supplier_name TEXT NOT NULL,
        status TEXT NOT NULL, lifecycle TEXT NOT NULL, purchase_date TEXT NOT NULL,
        subtotal REAL NOT NULL, gst_amount REAL NOT NULL, discount REAL NOT NULL,
        total REAL NOT NULL, paid REAL NOT NULL DEFAULT 0, balance REAL NOT NULL,
        payment_mode TEXT, notes TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS purchase_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
        product_id TEXT REFERENCES products(id), description TEXT NOT NULL, qty REAL NOT NULL,
        rate REAL NOT NULL, gst_pct REAL NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS accounts (
        name TEXT PRIMARY KEY, account_type TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS journal_entries (
        id TEXT PRIMARY KEY, entry_date TEXT NOT NULL, narration TEXT NOT NULL,
        reference TEXT, created_by TEXT NOT NULL, source TEXT NOT NULL,
        source_id TEXT, idempotency_key TEXT NOT NULL UNIQUE, reversed_at TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS journal_entry_lines (
        id INTEGER PRIMARY KEY AUTOINCREMENT, journal_entry_id TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
        account_name TEXT NOT NULL REFERENCES accounts(name), debit REAL NOT NULL DEFAULT 0,
        credit REAL NOT NULL DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS expenses (
        id TEXT PRIMARY KEY, account_name TEXT NOT NULL REFERENCES accounts(name),
        amount REAL NOT NULL, expense_date TEXT NOT NULL, payment_mode TEXT NOT NULL,
        narration TEXT NOT NULL, journal_entry_id TEXT REFERENCES journal_entries(id)
      )`,
      `CREATE TABLE IF NOT EXISTS customer_payments (
        id TEXT PRIMARY KEY, customer_id TEXT REFERENCES customers(id), invoice_id TEXT REFERENCES invoices(id),
        amount REAL NOT NULL, payment_date TEXT NOT NULL, payment_mode TEXT NOT NULL,
        journal_entry_id TEXT REFERENCES journal_entries(id), idempotency_key TEXT NOT NULL UNIQUE
      )`,
      `CREATE TABLE IF NOT EXISTS supplier_payments (
        id TEXT PRIMARY KEY, supplier_id TEXT REFERENCES suppliers(id), purchase_id TEXT REFERENCES purchases(id),
        amount REAL NOT NULL, payment_date TEXT NOT NULL, payment_mode TEXT NOT NULL,
        journal_entry_id TEXT REFERENCES journal_entries(id), idempotency_key TEXT NOT NULL UNIQUE
      )`,
    ],
  },
  {
    version: 2,
    name: 'repository-metadata-and-document-persistence',
    statements: [
      'ALTER TABLE invoices ADD COLUMN metadata_json TEXT',
      'ALTER TABLE purchases ADD COLUMN metadata_json TEXT',
    ],
  },
  {
    version: 3,
    name: 'security-authentication-upgrade',
    statements: [],
  },
  {
    version: 4,
    name: 'indexes-settings-employees-and-stock-movements',
    statements: [
      'ALTER TABLE suppliers ADD COLUMN bank_name TEXT',
      'ALTER TABLE suppliers ADD COLUMN account_number TEXT',
      'ALTER TABLE suppliers ADD COLUMN ifsc TEXT',
      'ALTER TABLE suppliers ADD COLUMN upi_id TEXT',
      `CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS employees (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, alt_phone TEXT,
        email TEXT, address TEXT, role TEXT NOT NULL, department TEXT NOT NULL,
        joining_date TEXT NOT NULL, salary REAL NOT NULL DEFAULT 0, status TEXT NOT NULL,
        aadhaar TEXT, pan TEXT, bank_account TEXT, ifsc TEXT, emergency_contact TEXT,
        notes TEXT, attendance_json TEXT, salary_history_json TEXT,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      )`,
      'CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(invoice_date)',
      'CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id)',
      'CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(purchase_date)',
      'CREATE INDEX IF NOT EXISTS idx_purchases_supplier ON purchases(supplier_id)',
      'CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(product_id)',
      'CREATE INDEX IF NOT EXISTS idx_journal_entries_date ON journal_entries(entry_date)',
      'CREATE INDEX IF NOT EXISTS idx_audit_logs_occurred_at ON audit_logs(occurred_at)',
      'CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)',
    ],
  },
]

/* Isolated Phase 12.1 SQLite verification. This intentionally uses a temporary
 * database and the same migration/schema used by the Electron main process. */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const Database = require('better-sqlite3')
const { migrate } = require('../../../desktop/db/migrations.cjs')

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'patora-phase12-'))
const file = path.join(root, 'verification.sqlite')
let db = new Database(file)
migrate(db)
db.pragma('foreign_keys = ON')

const q = (sql, ...params) => db.prepare(sql).all(...params)
const one = (sql, ...params) => db.prepare(sql).get(...params)
const run = (sql, ...params) => db.prepare(sql).run(...params)
const tx = (work) => db.transaction(work)()
const count = (table) => Number(one(`SELECT COUNT(*) AS count FROM ${table}`).count)
const balanced = () => {
  const row = one('SELECT COALESCE(SUM(debit),0) AS debits, COALESCE(SUM(credit),0) AS credits FROM journal_entry_lines')
  assert.equal(Number(row.debits).toFixed(2), Number(row.credits).toFixed(2))
}
const journal = (id, source, sourceId, key, lines) => {
  if (one('SELECT id FROM journal_entries WHERE idempotency_key=?', key)) return
  run('INSERT INTO journal_entries (id,entry_date,narration,reference,created_by,source,source_id,idempotency_key) VALUES (?,?,?,?,?,?,?,?)', id, '2026-08-16', source, sourceId, 'Verification', source, sourceId, key)
  for (const [account, debit, credit] of lines) run('INSERT INTO journal_entry_lines (journal_entry_id,account_name,debit,credit) VALUES (?,?,?,?)', id, account, debit, credit)
}

for (const [name, type] of [['Cash in Hand', 'asset'], ['Stock / Inventory', 'asset'], ['Sundry Debtors', 'asset'], ['Sundry Creditors', 'liability'], ['Sales Revenue', 'income'], ['GST Payable (CGST)', 'liability'], ['GST Payable (SGST)', 'liability'], ['GST Input Credit', 'asset'], ['Office Expenses', 'expense']]) run('INSERT INTO accounts(name,account_type) VALUES (?,?)', name, type)
run('INSERT INTO users VALUES (?,?,?,?,?,?,?,?,?,?)', 'USR-1', 'owner', 'Owner', 'owner@example.test', 'sha256:test', 'Admin', 'active', '2026-08-16', '2026-08-16', null)
run('INSERT INTO customers(id,name,contact,phone,address,city,state,pincode,category,status,credit_limit,since,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', 'CUS-1', 'Verification Customer', 'Owner', '9000000000', 'Test', 'Test', 'TS', '000000', 'retail', 'active', 0, '2026-08-16', '2026-08-16', '2026-08-16')
run('INSERT INTO suppliers(id,name,contact,phone,address,city,state,pincode,category,status,credit_limit,since,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', 'SUP-1', 'Verification Supplier', 'Owner', '9111111111', 'Test', 'Test', 'TS', '000000', 'other', 'active', 0, '2026-08-16', '2026-08-16', '2026-08-16')
run('INSERT INTO products VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', 'ITM-1', 'Verification Product', 'VERIFY-1', 'Test', 'other', 'pcs', 10, 20, 20, 5, 10, 0, 100, 'Test', 'Verification Supplier', null, 'active', '2026-08-16')

const baseline = { invoices: count('invoices'), movements: count('stock_movements'), journals: count('journal_entries'), stock: one('SELECT stock FROM products WHERE id=?', 'ITM-1').stock }

tx(() => {
  run('INSERT INTO invoices (id,customer_id,customer_name,phone,address,gstin,invoice_date,due_date,status,subtotal,gst_amount,discount,total,paid,balance,payment_mode,notes,created_at,metadata_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', 'INV-V1', 'CUS-1', 'Verification Customer', '9000000000', 'Test', '', '2026-08-16', '2026-08-16', 'paid', 20, 1, 0, 21, 21, 0, 'Cash', '', '2026-08-16', '{}')
  run('INSERT INTO invoice_items(invoice_id,product_id,description,qty,rate,gst_pct) VALUES (?,?,?,?,?,?)', 'INV-V1', 'ITM-1', 'Verification Product', 1, 20, 5)
  run('UPDATE products SET stock=stock-1 WHERE id=?', 'ITM-1')
  run('INSERT INTO stock_movements VALUES (?,?,?,?,?,?,?)', 'MOV-V1', 'ITM-1', -1, 'sale', 'INV-V1', 'Sale', '2026-08-16')
  journal('JE-V1', 'invoice', 'INV-V1', 'invoice:INV-V1', [['Sundry Debtors', 21, 0], ['Sales Revenue', 0, 20], ['GST Payable (CGST)', 0, .5], ['GST Payable (SGST)', 0, .5]])
  journal('JE-V1P', 'invoice_payment', 'INV-V1', 'invoice-payment:INV-V1:21:2026-08-16', [['Cash in Hand', 21, 0], ['Sundry Debtors', 0, 21]])
  run('INSERT INTO invoice_payments VALUES (?,?,?,?,?)', 'PAY-V1', 'INV-V1', 21, 'Cash', '2026-08-16')
})
assert.equal(count('invoices'), baseline.invoices + 1)
assert.equal(one('SELECT stock FROM products WHERE id=?', 'ITM-1').stock, baseline.stock - 1)
assert.equal(count('invoice_items'), 1)
assert.equal(count('invoice_payments'), 1)
balanced()

const beforeRollback = { invoices: count('invoices'), movements: count('stock_movements'), journals: count('journal_entries'), stock: one('SELECT stock FROM products WHERE id=?', 'ITM-1').stock }
assert.throws(() => tx(() => {
  run('INSERT INTO invoices (id,customer_id,customer_name,phone,address,gstin,invoice_date,due_date,status,subtotal,gst_amount,discount,total,paid,balance,payment_mode,notes,created_at,metadata_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', 'INV-ROLLBACK', 'CUS-1', 'Verification Customer', '9000000000', 'Test', '', '2026-08-16', '2026-08-16', 'paid', 20, 1, 0, 21, 21, 0, 'Cash', '', '2026-08-16', '{}')
  run('UPDATE products SET stock=stock-1 WHERE id=?', 'ITM-1')
  run('INSERT INTO stock_movements VALUES (?,?,?,?,?,?,?)', 'MOV-ROLLBACK', 'ITM-1', -1, 'sale', 'INV-ROLLBACK', 'Sale', '2026-08-16')
  throw new Error('forced accounting failure')
}))
assert.deepEqual({ invoices: count('invoices'), movements: count('stock_movements'), journals: count('journal_entries'), stock: one('SELECT stock FROM products WHERE id=?', 'ITM-1').stock }, beforeRollback)

tx(() => {
  run('INSERT INTO purchases (id,supplier_name,status,lifecycle,purchase_date,subtotal,gst_amount,discount,total,paid,balance,payment_mode,notes,metadata_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', 'PO-V1', 'Verification Supplier', 'received', 'CONFIRMED', '2026-08-16', 30, 1.5, 0, 31.5, 0, 31.5, 'Credit', '', '{}')
  run('INSERT INTO purchase_items(purchase_id,product_id,description,qty,rate,gst_pct) VALUES (?,?,?,?,?,?)', 'PO-V1', 'ITM-1', 'Verification Product', 3, 10, 5)
  run('UPDATE products SET stock=stock+3 WHERE id=?', 'ITM-1')
  run('INSERT INTO stock_movements VALUES (?,?,?,?,?,?,?)', 'MOV-PV1', 'ITM-1', 3, 'purchase', 'PO-V1', 'Purchase confirmed', '2026-08-16')
  journal('JE-PV1', 'purchase', 'PO-V1', 'purchase:PO-V1', [['Stock / Inventory', 30, 0], ['GST Input Credit', 1.5, 0], ['Sundry Creditors', 0, 31.5]])
})
balanced()
const beforePurchaseRollback = { purchases: count('purchases'), movements: count('stock_movements'), journals: count('journal_entries'), stock: one('SELECT stock FROM products WHERE id=?', 'ITM-1').stock }
assert.throws(() => tx(() => { run('UPDATE products SET stock=stock+2 WHERE id=?', 'ITM-1'); run('INSERT INTO stock_movements VALUES (?,?,?,?,?,?,?)', 'MOV-PROLLBACK', 'ITM-1', 2, 'purchase', 'PO-ROLLBACK', 'Purchase confirmed', '2026-08-16'); throw new Error('forced accounting failure') }))
assert.deepEqual({ purchases: count('purchases'), movements: count('stock_movements'), journals: count('journal_entries'), stock: one('SELECT stock FROM products WHERE id=?', 'ITM-1').stock }, beforePurchaseRollback)

tx(() => { run('UPDATE invoices SET paid=paid+5,balance=balance-5,status=? WHERE id=?', 'partial', 'INV-V1'); run('INSERT INTO invoice_payments VALUES (?,?,?,?,?)', 'PAY-V1-2', 'INV-V1', 5, 'Cash', '2026-08-16'); journal('JE-V1P2', 'invoice_payment', 'INV-V1', 'invoice-payment:INV-V1:5:2026-08-16', [['Cash in Hand', 5, 0], ['Sundry Debtors', 0, 5]]) })
const paymentCount = count('invoice_payments')
assert.throws(() => tx(() => { run('UPDATE invoices SET paid=paid+2 WHERE id=?', 'INV-V1'); throw new Error('forced payment accounting failure') }))
assert.equal(count('invoice_payments'), paymentCount)

tx(() => { run('UPDATE invoices SET status=? WHERE id=?', 'cancelled', 'INV-V1'); run('UPDATE products SET stock=stock+1 WHERE id=?', 'ITM-1'); run('INSERT INTO stock_movements VALUES (?,?,?,?,?,?,?)', 'MOV-V1-RETURN', 'ITM-1', 1, 'purchase', 'INV-V1', 'Cancelled sale return', '2026-08-16'); run('UPDATE journal_entries SET reversed_at=? WHERE source_id=?', '2026-08-16', 'INV-V1') })
const afterCancel = one('SELECT stock FROM products WHERE id=?', 'ITM-1').stock
tx(() => { if (one('SELECT status FROM invoices WHERE id=?', 'INV-V1').status !== 'cancelled') throw new Error('not cancelled') })
assert.equal(one('SELECT stock FROM products WHERE id=?', 'ITM-1').stock, afterCancel)
balanced()

run('INSERT INTO audit_logs VALUES (?,?,?,?,?,?)', 'AUD-1', 'login', 'USR-1', null, '{}', '2026-08-16')
run('INSERT INTO audit_logs VALUES (?,?,?,?,?,?)', 'AUD-2', 'logout', 'USR-1', null, '{}', '2026-08-16')
assert.equal(one('SELECT role,status FROM users WHERE username=?', 'owner').role, 'Admin')
assert.equal(count('audit_logs'), 2)
assert.equal(db.pragma('foreign_keys', { simple: true }), 1)
assert.equal(count('invoice_items'), count('invoices'))
assert.equal(count('journal_entry_lines'), count('journal_entries') * 2 + 3)
assert.equal(q('SELECT 1 FROM invoice_items i LEFT JOIN invoices v ON v.id=i.invoice_id WHERE v.id IS NULL').length, 0)
assert.equal(q('SELECT 1 FROM purchase_items i LEFT JOIN purchases p ON p.id=i.purchase_id WHERE p.id IS NULL').length, 0)
assert.throws(() => run('INSERT INTO products VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', 'ITM-2', 'Duplicate SKU', 'VERIFY-1', 'Test', 'other', 'pcs', 1, 2, 2, 5, 0, 0, 1, 'Test', 'Test', null, 'active', '2026-08-16'))

db.close()
db = new Database(file)
db.pragma('foreign_keys = ON')
assert.equal(count('invoices'), 1)
assert.equal(count('purchases'), 1)
assert.equal(count('invoice_payments'), 2)
assert.equal(count('audit_logs'), 2)
assert.equal(one('SELECT stock FROM products WHERE id=?', 'ITM-1').stock, afterCancel)
balanced()
db.close()
fs.rmSync(root, { recursive: true, force: true })
console.log('PHASE12.1_SMOKE_PASS')
console.log('temporary database isolated:', file)

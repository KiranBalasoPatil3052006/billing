const assert = require('node:assert/strict')

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

async function inRenderer(win, expression, args) {
  return win.webContents.executeJavaScript(`(${expression.toString()})(${args === undefined ? '' : JSON.stringify(args)})`)
}

module.exports = async function smoke({ win, db, app }) {
  console.log('--- Phase 15B Clean Data Smoke Test Execution ---')

  // 1. Direct SQLite Database Table Audits
  const customersCount = db.prepare('SELECT COUNT(*) c FROM customers').get().c
  assert.equal(customersCount, 0, 'SQLite customers table must be completely empty (0 records)!')

  const suppliersCount = db.prepare('SELECT COUNT(*) c FROM suppliers').get().c
  assert.equal(suppliersCount, 0, 'SQLite suppliers table must be completely empty (0 records)!')

  const productsCount = db.prepare('SELECT COUNT(*) c FROM products').get().c
  assert.equal(productsCount, 0, 'SQLite products table must be completely empty (0 records)!')

  const invoicesCount = db.prepare('SELECT COUNT(*) c FROM invoices').get().c
  assert.equal(invoicesCount, 0, 'SQLite invoices table must be completely empty (0 records)!')

  const invoiceItemsCount = db.prepare('SELECT COUNT(*) c FROM invoice_items').get().c
  assert.equal(invoiceItemsCount, 0, 'SQLite invoice_items table must be completely empty (0 records)!')

  const purchasesCount = db.prepare('SELECT COUNT(*) c FROM purchases').get().c
  assert.equal(purchasesCount, 0, 'SQLite purchases table must be completely empty (0 records)!')

  const purchaseItemsCount = db.prepare('SELECT COUNT(*) c FROM purchase_items').get().c
  assert.equal(purchaseItemsCount, 0, 'SQLite purchase_items table must be completely empty (0 records)!')

  const journalEntriesCount = db.prepare('SELECT COUNT(*) c FROM journal_entries').get().c
  assert.equal(journalEntriesCount, 0, 'SQLite journal_entries table must be completely empty (0 records)!')

  const journalEntryLinesCount = db.prepare('SELECT COUNT(*) c FROM journal_entry_lines').get().c
  assert.equal(journalEntryLinesCount, 0, 'SQLite journal_entry_lines table must be completely empty (0 records)!')

  const stockMovementsCount = db.prepare('SELECT COUNT(*) c FROM stock_movements').get().c
  assert.equal(stockMovementsCount, 0, 'SQLite stock_movements table must be completely empty (0 records)!')

  console.log('SQLite Direct Audit: 0 customers, 0 suppliers, 0 products, 0 invoices, 0 purchases, 0 journal entries.')

  // 2. Application UI Loaded Verification
  const loaded = await inRenderer(win, () => Boolean(document.querySelector('body')))
  assert.equal(loaded, true, 'Renderer application failed to load body element!')

  console.log('Application UI loaded successfully and all 10 SQLite database clean data assertions passed.')

  return { cleanDataVerified: true }
}

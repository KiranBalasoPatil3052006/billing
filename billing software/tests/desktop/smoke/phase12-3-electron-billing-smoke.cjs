const assert = require('node:assert/strict')

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
async function inRenderer(win, expression, args) {
  return win.webContents.executeJavaScript(`(${expression.toString()})(${args === undefined ? '' : JSON.stringify(args)})`)
}
const visible = element => element && getComputedStyle(element).display !== 'none' && getComputedStyle(element).visibility !== 'hidden' && element.getClientRects().length > 0
async function diagnostics(win, expected, selector) {
  return inRenderer(win, ({ expected, selector }) => ({
    expected, selector, matches: document.querySelectorAll(selector).length,
    visibleControls: [...document.querySelectorAll('button,input,select,[role="button"]')].filter(e => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length }).map(e => (e.textContent || e.getAttribute('placeholder') || e.getAttribute('data-testid') || '').trim()).filter(Boolean).slice(0, 60),
    location: location.href, page: document.querySelector('[data-testid="billing-page"]') ? 'Billing' : (document.body.innerText || '').slice(0, 100),
    selectedCustomer: document.querySelector('[data-testid="billing-customer"]')?.value || null,
    selectedProduct: document.querySelector('[data-testid="billing-product"]')?.value || null,
    quantity: document.querySelector('[data-testid="billing-quantity"]')?.value || null,
    subtotal: document.querySelector('[data-testid="billing-subtotal"]')?.textContent || null,
    gst: document.querySelector('[data-testid="billing-gst-total"]')?.textContent || null,
    total: document.querySelector('[data-testid="billing-total"]')?.textContent || null,
    drawerState: [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter(id => id?.includes('drawer') || id?.includes('billing')).slice(0, 30),
  }), { expected, selector })
}
async function click(win, selector, expected, double = false) {
  const result = await inRenderer(win, ({ selector, double }) => {
    const matches = [...document.querySelectorAll(selector)].filter(e => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length })
    if (matches.length !== 1) return { ok: false, matches: matches.length }
    matches[0].click(); if (double) matches[0].click(); return { ok: true }
  }, { selector, double })
  if (!result.ok) throw new Error(`Expected one visible control for ${expected}; ${JSON.stringify(await diagnostics(win, expected, selector))}`)
}
async function fill(win, selector, value, expected) {
  const result = await inRenderer(win, ({ selector, value }) => {
    const matches = [...document.querySelectorAll(selector)].filter(e => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length })
    if (matches.length !== 1) return { ok: false, matches: matches.length }
    const input = matches[0]; const proto = input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); return { ok: true }
  }, { selector, value })
  if (!result.ok) throw new Error(`Expected one visible field for ${expected}; ${JSON.stringify(await diagnostics(win, expected, selector))}`)
}
async function until(win, predicate, expected, timeout = 8000) {
  const started = Date.now(); while (Date.now() - started < timeout) { if (await inRenderer(win, predicate)) return; await wait(100) }
  throw new Error(`Timed out waiting for ${expected}; ${JSON.stringify(await diagnostics(win, expected, 'body'))}`)
}
function seed(db) {
  const date = new Date().toISOString().slice(0, 10)
  db.prepare('INSERT INTO customers (id,name,contact,phone,address,city,state,pincode,category,status,credit_limit,since,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('CUS-BILL-1', 'Billing Test Customer', 'Verification Owner', '9000000099', 'Test Address', 'Test City', 'TS', '000001', 'retail', 'active', 0, date, date, date)
  db.prepare('INSERT INTO products (id,name,sku,brand,category,unit,stock,min_stock,max_stock,purchase_rate,selling_rate,mrp,gst_pct,location,supplier,description,status,last_updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('ITM-BILL-1', 'Billing Test Product', 'BILL-SKU-1', 'Test', 'other', 'pcs', 10, 2, 100, 10, 20, 20, 18, 'Test', 'Test Supplier', null, 'active', date)
  db.prepare('INSERT INTO stock_movements (id,product_id,quantity,movement_type,reference,reason,occurred_at) VALUES (?,?,?,?,?,?,?)').run('MOV-BILL-OPEN', 'ITM-BILL-1', 10, 'purchase', 'BILL-OPEN', 'Opening stock', date)
}

module.exports = async ({ win, db }) => {
  seed(db)
  const result = { startup: true, sqlite: true, renderer: false, auth: false, billingNavigation: false, customerSelection: false, productSelection: false, quantity: false, subtotal: false, discount: false, gst: false, invoiceTotal: false, invoiceCreation: false, invoicePersistence: false, stockReduction: false, stockMovement: false, accountingTransaction: false, accountingBalance: false, customerReceivable: false, insufficientStockRejection: false, duplicateSubmissionProtection: false }
  await until(win, () => Boolean(document.querySelector('[data-testid="auth-form"]')), 'authentication form'); result.renderer = true
  await fill(win, '[data-testid="auth-display-name"]', 'Billing Owner', 'owner display name'); await fill(win, '[data-testid="auth-identifier"]', 'billing-owner', 'owner username'); await fill(win, '[data-testid="auth-email"]', 'billing-owner@example.com', 'owner email'); await fill(win, '[data-testid="auth-password"]', 'correct horse battery', 'owner password'); await fill(win, '[data-testid="auth-confirm-password"]', 'correct horse battery', 'confirm owner password'); await click(win, '[data-testid="auth-submit"]', 'create owner account')
  await until(win, () => Boolean(document.querySelector('[data-testid="nav-billing"]')), 'authenticated navigation'); result.auth = true
  await click(win, '[data-testid="nav-billing"]', 'navigate to Billing'); await until(win, () => Boolean(document.querySelector('[data-testid="billing-page"]')), 'Billing page'); result.billingNavigation = true
  await click(win, '[data-testid="billing-new-invoice"]', 'open new invoice drawer'); await until(win, () => Boolean(document.querySelector('[data-testid="billing-customer"]')), 'billing customer selector')
  await fill(win, '[data-testid="billing-customer"]', 'Billing Test', 'customer search'); await until(win, () => document.querySelectorAll('[data-testid="billing-customer-option"]').length === 1, 'customer suggestion'); await click(win, '[data-testid="billing-customer-option"]', 'select existing customer'); result.customerSelection = true
  await fill(win, '[data-testid="billing-product"]', 'Billing Test Product', 'product selector'); await fill(win, '[data-testid="billing-quantity"]', '2', 'invoice quantity'); await fill(win, '[data-testid="billing-discount"]', '5', 'invoice discount'); result.productSelection = true; result.quantity = true; result.discount = true
  await until(win, () => document.querySelector('[data-testid="billing-product"]')?.value === 'Billing Test Product' && document.querySelector('[data-testid="billing-rate"]')?.value === '20', 'selected product price')
  const totals = await inRenderer(win, () => ({ subtotal: document.querySelector('[data-testid="billing-subtotal"]')?.textContent, gst: document.querySelector('[data-testid="billing-gst-total"]')?.textContent, total: document.querySelector('[data-testid="billing-total"]')?.textContent }))
  assert.match(totals.subtotal, /40/); assert.match(totals.gst, /7\.2/); assert.match(totals.total, /42\.2/); result.subtotal = result.gst = result.invoiceTotal = true
  await fill(win, '[data-testid="billing-payment-mode"]', 'Credit', 'credit payment mode').catch(() => {})
  const before = { invoices: db.prepare('SELECT COUNT(*) count FROM invoices').get().count, movements: db.prepare("SELECT COUNT(*) count FROM stock_movements WHERE product_id='ITM-BILL-1' AND movement_type='sale'").get().count, journals: db.prepare("SELECT COUNT(*) count FROM journal_entries WHERE source='invoice'").get().count, stock: db.prepare("SELECT stock FROM products WHERE id='ITM-BILL-1'").get().stock }
  await click(win, '[data-testid="billing-save"]', 'save invoice')
  await until(win, () => !document.querySelector('[data-testid="billing-customer"]'), 'invoice drawer close');
  await until(win, () => Boolean(document.querySelector('[data-testid="invoice-row"]')), 'invoice row in list');
  const rowText = await inRenderer(win, () => document.querySelector('[data-testid="invoice-row"]')?.innerText || '');
  assert.ok(rowText.includes('Billing Test Customer') && rowText.includes('42.2'), `Unexpected invoice row text: ${JSON.stringify(rowText)}`);
  result.invoiceCreation = true
  const invoice = db.prepare("SELECT * FROM invoices WHERE customer_id='CUS-BILL-1' ORDER BY rowid DESC LIMIT 1").get(); assert.ok(invoice); result.invoicePersistence = Boolean(db.prepare('SELECT 1 FROM invoice_items WHERE invoice_id=? AND product_id=?').get(invoice.id, 'ITM-BILL-1'))
  const after = { movement: db.prepare('SELECT * FROM stock_movements WHERE product_id=? AND reference=? AND movement_type=\'sale\'').get('ITM-BILL-1', invoice.id), stock: db.prepare('SELECT stock FROM products WHERE id=?').get('ITM-BILL-1').stock, invoiceJournals: db.prepare("SELECT COUNT(*) count FROM journal_entries WHERE source='invoice' AND source_id=?").get(invoice.id).count, journalLines: db.prepare('SELECT COALESCE(SUM(debit),0) debit, COALESCE(SUM(credit),0) credit FROM journal_entry_lines WHERE journal_entry_id IN (SELECT id FROM journal_entries WHERE source_id=?)').get(invoice.id) }
  assert.equal(after.stock, before.stock - 2); assert.equal(after.movement.quantity, -2); assert.equal(after.invoiceJournals, 1); assert.equal(Number(after.journalLines.debit).toFixed(2), Number(after.journalLines.credit).toFixed(2)); result.stockReduction = true; result.stockMovement = true; result.accountingTransaction = true; result.accountingBalance = true; result.customerReceivable = invoice.balance === invoice.total

  await click(win, '[data-testid="billing-new-invoice"]', 'open insufficient stock invoice'); await until(win, () => Boolean(document.querySelector('[data-testid="billing-customer"]')), 'insufficient stock drawer'); await fill(win, '[data-testid="billing-customer"]', 'Billing Test Customer', 'customer'); await fill(win, '[data-testid="billing-product"]', 'Billing Test Product', 'product'); await fill(win, '[data-testid="billing-quantity"]', '99', 'excess quantity'); await click(win, '[data-testid="billing-save"]', 'reject insufficient stock'); await until(win, () => document.querySelector('[data-testid="billing-customer"]') && document.body.innerText.includes('Insufficient stock'), 'insufficient stock rejection'); assert.equal(db.prepare('SELECT COUNT(*) count FROM invoices').get().count, before.invoices + 1); assert.equal(db.prepare('SELECT stock FROM products WHERE id=?').get('ITM-BILL-1').stock, after.stock); result.insufficientStockRejection = true; await click(win, '[data-testid="billing-close"]', 'close rejected invoice')

  await click(win, '[data-testid="billing-new-invoice"]', 'open duplicate submission invoice'); await until(win, () => Boolean(document.querySelector('[data-testid="billing-customer"]')), 'duplicate submission drawer'); await fill(win, '[data-testid="billing-customer"]', 'Billing Test Customer', 'customer'); await fill(win, '[data-testid="billing-product"]', 'Billing Test Product', 'product'); await fill(win, '[data-testid="billing-quantity"]', '1', 'duplicate quantity'); await click(win, '[data-testid="billing-save"]', 'submit duplicate invoice action', true); await until(win, () => !document.querySelector('[data-testid="billing-customer"]'), 'duplicate drawer close'); await wait(250); const final = { invoices: db.prepare('SELECT COUNT(*) count FROM invoices').get().count, movements: db.prepare("SELECT COUNT(*) count FROM stock_movements WHERE product_id='ITM-BILL-1' AND movement_type='sale'").get().count, stock: db.prepare('SELECT stock FROM products WHERE id=?').get('ITM-BILL-1').stock }; assert.equal(final.invoices, before.invoices + 2); assert.equal(final.movements, before.movements + 2); assert.equal(final.stock, after.stock - 1); result.duplicateSubmissionProtection = true
  return result
}

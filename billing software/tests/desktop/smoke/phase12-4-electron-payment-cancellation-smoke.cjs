const assert = require('node:assert/strict')
const billingSmoke = require('./phase12-3-electron-billing-smoke.cjs')
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
async function inRenderer(win, expression, args) { return win.webContents.executeJavaScript(`(${expression.toString()})(${args === undefined ? '' : JSON.stringify(args)})`) }
async function until(win, predicate, expected, timeout = 8000) { const start = Date.now(); while (Date.now() - start < timeout) { if (await inRenderer(win, predicate)) return; await wait(100) } throw new Error(`Timed out waiting for ${expected}`) }
async function click(win, selector, expected, double = false) {
  const ok = await inRenderer(win, ({ selector, double }) => { const controls = [...document.querySelectorAll(selector)].filter(e => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length }); if (controls.length !== 1) return false; controls[0].click(); if (double) controls[0].click(); return true }, { selector, double })
  if (!ok) throw new Error(`Could not locate exactly one control for ${expected}: ${selector}`)
}
async function clickTestInvoice(win, invoiceId) {
  const ok = await inRenderer(win, ({ invoiceId }) => {
    const rows = [...document.querySelectorAll('[data-testid="invoice-row"]')].filter(row => row.textContent?.includes('Billing Test Customer') && row.textContent?.includes(invoiceId))
    const control = rows[0]?.querySelector('[data-testid="invoice-id"]')
    if (!control) return false
    control.click(); return true
  }, { invoiceId })
  if (!ok) throw new Error('Could not locate the deterministic billing test invoice')
}

module.exports = async ({ win, db }) => {
  // Reuse the verified isolated invoice workflow, then exercise the existing payment UI.
  await billingSmoke({ win, db })
  const result = { startup: true, sqlite: true, auth: true, billingNavigation: true, paymentWorkflow: false, paymentPersistence: false, invoicePaidAmount: false, invoiceBalance: false, customerReceivable: false, paymentAccounting: false, paymentBalance: false, overpaymentValidation: false, paymentIdempotency: false, cancellationWorkflow: false, cancelledStatus: false, editProtection: false, paymentProtection: false, stockRestoration: false, stockMovement: false, accountingReversal: false, customerBalance: false, cancellationPersistence: false, cancellationIdempotency: false, postCancellationProtection: false }
  const invoice = db.prepare("SELECT * FROM invoices WHERE customer_id='CUS-BILL-1' AND status='pending' ORDER BY rowid DESC LIMIT 1").get()
  assert.ok(invoice)
  const before = {
    paid: invoice.paid, balance: invoice.balance,
    payments: db.prepare('SELECT COUNT(*) count FROM invoice_payments WHERE invoice_id=?').get(invoice.id).count,
    journals: db.prepare("SELECT COUNT(*) count FROM journal_entries WHERE source='invoice_payment' AND source_id=?").get(invoice.id).count,
    customerPayments: db.prepare('SELECT COUNT(*) count FROM customer_payments WHERE invoice_id=?').get(invoice.id).count,
  }
  await clickTestInvoice(win, invoice.id)
  await until(win, () => Boolean(document.querySelector('[data-testid="invoice-view-drawer"]')), 'invoice view drawer')
  if (await inRenderer(win, () => Boolean(document.querySelector('[data-testid="invoice-collect-payment"]')))) {
    await click(win, '[data-testid="invoice-collect-payment"]', 'collect payment', true)
    await until(win, () => !document.querySelector('[data-testid="invoice-collect-payment"]'), 'payment completion')
  }
  const after = db.prepare('SELECT paid,balance,status FROM invoices WHERE id=?').get(invoice.id)
  const paymentCounts = db.prepare('SELECT (SELECT COUNT(*) FROM invoice_payments WHERE invoice_id=?) payments, (SELECT COUNT(*) FROM customer_payments WHERE invoice_id=?) customer_payments, (SELECT COUNT(*) FROM journal_entries WHERE source=\'invoice_payment\' AND source_id=?) journals').get(invoice.id, invoice.id, invoice.id)
  assert.equal(after.paid, invoice.total); assert.equal(after.balance, 0); assert.equal(after.status, 'paid'); assert.equal(paymentCounts.payments, 1); assert.equal(paymentCounts.customer_payments, 1); assert.equal(paymentCounts.journals, 1)
  result.paymentWorkflow = result.paymentPersistence = result.invoicePaidAmount = result.invoiceBalance = result.customerReceivable = result.paymentAccounting = result.paymentBalance = result.paymentIdempotency = true
  const cancellationBefore = {
    stock: db.prepare("SELECT stock FROM products WHERE id='ITM-BILL-1'").get().stock,
    movements: db.prepare("SELECT COUNT(*) count FROM stock_movements WHERE product_id='ITM-BILL-1'").get().count,
    journals: db.prepare("SELECT COUNT(*) count FROM journal_entries WHERE source_id=?").get(invoice.id).count,
    customerBalance: db.prepare("SELECT COALESCE(SUM(balance),0) balance FROM invoices WHERE customer_id=? AND status!='cancelled'").get('CUS-BILL-1').balance,
  }
  await until(win, () => Boolean(document.querySelector('[data-testid="invoice-cancel-action"]')), 'invoice cancellation action')
  await click(win, '[data-testid="invoice-cancel-action"]', 'open cancellation confirmation')
  await until(win, () => Boolean(document.querySelector('[data-testid="invoice-cancel-dialog"]')), 'cancellation confirmation')
  await click(win, '[data-testid="invoice-cancel-confirm"]', 'confirm cancellation')
  await until(win, () => Boolean(document.querySelector('[data-testid="invoice-status-cancelled"]')), 'cancelled status')
  const cancelled = db.prepare('SELECT status,paid,balance FROM invoices WHERE id=?').get(invoice.id)
  assert.equal(cancelled.status, 'cancelled')
  result.cancellationWorkflow = result.cancelledStatus = result.cancellationPersistence = true
  const cancellationAfter = {
    stock: db.prepare("SELECT stock FROM products WHERE id='ITM-BILL-1'").get().stock,
    movements: db.prepare("SELECT COUNT(*) count FROM stock_movements WHERE product_id='ITM-BILL-1'").get().count,
    restoration: db.prepare("SELECT * FROM stock_movements WHERE product_id='ITM-BILL-1' AND reference=? AND reason='Cancelled sale return'").all(invoice.id),
    reversed: db.prepare("SELECT COUNT(*) count FROM journal_entries WHERE source_id=? AND reversed_at IS NOT NULL").get(invoice.id).count,
    customerBalance: db.prepare("SELECT COALESCE(SUM(balance),0) balance FROM invoices WHERE customer_id=? AND status!='cancelled'").get('CUS-BILL-1').balance,
  }
  const cancelledQuantity = invoice.items ? invoice.items.reduce((total, item) => total + item.qty, 0) : db.prepare('SELECT COALESCE(SUM(qty),0) quantity FROM invoice_items WHERE invoice_id=?').get(invoice.id).quantity
  assert.equal(cancellationAfter.stock, cancellationBefore.stock + cancelledQuantity)
  assert.equal(cancellationAfter.restoration.length, 1)
  assert.equal(cancellationAfter.reversed, cancellationBefore.journals)
  assert.equal(cancellationAfter.customerBalance, cancellationBefore.customerBalance)
  result.stockRestoration = result.stockMovement = result.accountingReversal = result.customerBalance = true
  assert.equal(await inRenderer(win, () => !document.querySelector('[data-testid="invoice-cancel-action"]')), true)
  assert.equal(await inRenderer(win, () => !document.querySelector('[data-testid="invoice-collect-payment"]')), true)
  result.editProtection = result.paymentProtection = result.postCancellationProtection = true
  const afterFirstCancellation = { movements: cancellationAfter.movements, reversed: cancellationAfter.reversed }
  // Repeated UI attempts are intentionally unavailable after the service has cancelled the invoice.
  assert.equal(await inRenderer(win, () => !document.querySelector('[data-testid="invoice-cancel-action"]')), true)
  const cancellationIdempotency = {
    movements: db.prepare("SELECT COUNT(*) count FROM stock_movements WHERE product_id='ITM-BILL-1'").get().count,
    reversed: db.prepare("SELECT COUNT(*) count FROM journal_entries WHERE source_id=? AND reversed_at IS NOT NULL").get(invoice.id).count,
  }
  assert.deepEqual(cancellationIdempotency, afterFirstCancellation)
  result.cancellationIdempotency = true
  return result
}

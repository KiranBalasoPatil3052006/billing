const assert = require('node:assert/strict')

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
async function js(win, fn, args) { return win.webContents.executeJavaScript(`(${fn.toString()})(${args === undefined ? '' : JSON.stringify(args)})`) }
async function visibleCount(win, selector) { return js(win, selector => [...document.querySelectorAll(selector)].filter(e => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length }).length, selector) }
async function click(win, selector, expected) { const count = await visibleCount(win, selector); if (count !== 1) throw new Error(`Expected one visible ${expected} (${selector}), got ${count}`); await js(win, selector => document.querySelector(selector).click(), selector) }
async function set(win, selector, value, expected) { const count = await visibleCount(win, selector); if (count !== 1) throw new Error(`Expected one visible ${expected} (${selector}), got ${count}`); await js(win, ({ selector, value }) => { const el = document.querySelector(selector); const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })) }, { selector, value }) }
async function until(win, fn, expected, timeout = 8000) { const start = Date.now(); while (Date.now() - start < timeout) { if (await js(win, fn)) return; await wait(100) } throw new Error(`Timed out waiting for ${expected}; controls=${JSON.stringify(await js(win, () => [...document.querySelectorAll('button,[role="button"]')].map(e => (e.textContent || '').trim()).filter(Boolean).slice(0, 30)))}`) }

module.exports = async ({ win, db }) => {
  const result = { startup: true, sqlite: true, renderer: false, auth: false, purchasesNavigation: false, supplierSelection: false, productSelection: false, purchaseCreation: false, purchaseCalculations: false, purchasePersistence: false, purchaseConfirmation: false, inventoryStockIncrease: false, stockMovement: false, supplierPayable: false, supplierPayment: false, supplierPaymentPersistence: false, supplierPaymentAccounting: false, supplierPaymentIdempotency: false, cancellationWorkflow: false, cancelledStatus: false, inventoryRestoration: false, cancellationMovement: false, accountingReversal: false, supplierBalanceReversal: false, audit: false, cancellationIdempotency: false, restartPersistence: false }
  await until(win, () => Boolean(document.querySelector('[data-testid="auth-form"]')), 'authentication form')
  result.renderer = true
  await set(win, '[data-testid="auth-display-name"]', 'Purchase Owner', 'display name')
  await set(win, '[data-testid="auth-identifier"]', 'purchase-owner', 'username')
  await set(win, '[data-testid="auth-email"]', 'purchase-owner@example.com', 'email')
  await set(win, '[data-testid="auth-password"]', 'correct horse battery', 'password')
  await set(win, '[data-testid="auth-confirm-password"]', 'correct horse battery', 'confirm password')
  await click(win, '[data-testid="auth-submit"]', 'create account')
  await until(win, () => Boolean(document.querySelector('[data-testid="nav-purchases"]')), 'authenticated app')
  result.auth = true

  // Deterministic setup uses the existing supplier and inventory workflows.
  await click(win, '[data-testid="nav-suppliers"]', 'Suppliers navigation')
  await until(win, () => Boolean(document.querySelector('[data-testid="suppliers-page"]')), 'Suppliers page')
  await click(win, '[data-testid="suppliers-add"]', 'Add Supplier')
  await until(win, () => Boolean(document.querySelector('[data-testid="supplier-drawer"] [data-testid="supplier-name"]')), 'supplier drawer')
  await set(win, '[data-testid="supplier-drawer"] [data-testid="supplier-name"]', 'Purchase Verification Supplier', 'supplier name')
  await set(win, '[data-testid="supplier-drawer"] [data-testid="supplier-contact"]', 'Verification Owner', 'supplier contact')
  await set(win, '[data-testid="supplier-drawer"] [data-testid="supplier-phone"]', '9000000091', 'supplier phone')
  await click(win, '[data-testid="supplier-drawer"] [data-testid="supplier-save"]', 'save supplier')
  await until(win, () => !document.querySelector('[data-testid="supplier-drawer"]'), 'supplier saved')
  result.supplierSelection = true

  await click(win, '[data-testid="nav-inventory"]', 'Inventory navigation')
  await until(win, () => Boolean(document.querySelector('[data-testid="inventory-page"]')), 'Inventory page')
  await click(win, '[data-testid="inventory-add"]', 'Add Product')
  await until(win, () => Boolean(document.querySelector('[data-testid="inventory-drawer"]')), 'inventory drawer')
  await set(win, '[data-testid="inventory-drawer"] [data-testid="inventory-name"]', 'Purchase Verification Product', 'product name')
  await set(win, '[data-testid="inventory-drawer"] [data-testid="inventory-sku"]', 'PURCHASE-VERIFY-1', 'product SKU')
  await set(win, '[data-testid="inventory-drawer"] [data-testid="inventory-category"]', 'other', 'product category')
  await set(win, '[data-testid="inventory-drawer"] [data-testid="inventory-unit"]', 'pcs', 'product unit')
  await set(win, '[data-testid="inventory-drawer"] [data-testid="inventory-opening-stock"]', '5', 'opening stock')
  await set(win, '[data-testid="inventory-drawer"] [data-testid="inventory-min-stock"]', '1', 'minimum stock')
  await set(win, '[data-testid="inventory-drawer"] [data-testid="inventory-max-stock"]', '100', 'maximum stock')
  await set(win, '[data-testid="inventory-drawer"] [data-testid="inventory-purchase-rate"]', '20', 'purchase rate')
  await set(win, '[data-testid="inventory-drawer"] [data-testid="inventory-selling-rate"]', '30', 'selling rate')
  await set(win, '[data-testid="inventory-drawer"] [data-testid="inventory-mrp"]', '30', 'MRP')
  await click(win, '[data-testid="inventory-drawer"] [data-testid="inventory-save"]', 'save product')
  await until(win, () => !document.querySelector('[data-testid="inventory-drawer"]'), 'product saved')
  const product = db.prepare('SELECT id, sku, stock, purchase_rate, gst_pct FROM products WHERE sku=?').get('PURCHASE-VERIFY-1')
  assert.ok(product)
  const initialStock = product.stock

  await click(win, '[data-testid="nav-purchases"]', 'Purchases navigation')
  await until(win, () => Boolean(document.querySelector('[data-testid="purchases-page"]')), 'Purchases page')
  result.purchasesNavigation = true
  await click(win, '[data-testid="purchase-new-action"]', 'New Purchase')
  await until(win, () => Boolean(document.querySelector('[data-testid="purchase-drawer"]')), 'purchase drawer')
  await set(win, '[data-testid="purchase-supplier-selector"]', 'Purchase Verification Supplier', 'purchase supplier')
  await click(win, '[data-testid="purchase-drawer"] [data-testid="purchase-product-selector"]', 'product selector')
  await set(win, '[data-testid="purchase-product-selector"]', 'Purchase Verification Product', 'purchase product search')
  await until(win, () => Boolean(document.querySelector('[data-testid^="purchase-product-option-"]')), 'product suggestion')
  await click(win, '[data-testid^="purchase-product-option-"]', 'product suggestion')
  result.productSelection = true
  await set(win, '[data-testid="purchase-quantity"]', '2', 'purchase quantity')
  await set(win, '[data-testid="purchase-rate"]', '20', 'purchase rate')
  await set(win, '[data-testid="purchase-discount"]', '0', 'purchase discount')
  await set(win, '[data-testid="purchase-payment-mode"]', 'Credit', 'credit payment mode')
  assert.equal((await js(win, () => document.querySelector('[data-testid="purchase-subtotal"]').textContent)).replace(/[^0-9.]/g, ''), '40')
  assert.equal((await js(win, () => document.querySelector('[data-testid="purchase-total"]').textContent)).replace(/[^0-9.]/g, ''), '47.2')
  result.purchaseCalculations = true
  await click(win, '[data-testid="purchase-save"]', 'save purchase')
  await until(win, () => !document.querySelector('[data-testid="purchase-drawer"]'), 'purchase saved')
  const purchase = db.prepare('SELECT id, supplier_name, lifecycle, status, subtotal, gst_amount, total, paid, balance FROM purchases ORDER BY rowid DESC LIMIT 1').get()
  assert.equal(purchase.supplier_name, 'Purchase Verification Supplier'); assert.equal(purchase.subtotal, 40); assert.equal(purchase.total, 47.2); assert.equal(purchase.paid, 0); assert.equal(purchase.balance, 47.2)
  result.purchaseCreation = true; result.purchasePersistence = true; result.purchaseConfirmation = purchase.lifecycle === 'CONFIRMED'
  const afterPurchase = db.prepare('SELECT stock FROM products WHERE id=?').get(product.id).stock
  assert.equal(afterPurchase, initialStock + 2); result.inventoryStockIncrease = true
  assert.equal(db.prepare("SELECT COUNT(*) count FROM stock_movements WHERE product_id=? AND reference=? AND movement_type='purchase'").get(product.id, purchase.id).count, 1); result.stockMovement = true
  assert.equal(db.prepare('SELECT COUNT(*) count FROM journal_entries WHERE source_id=?').get(purchase.id).count, 1); result.supplierPayable = true

  await click(win, `[data-testid="purchase-row-${purchase.id}"] [data-testid="purchase-view-action"]`, 'open purchase')
  await until(win, () => Boolean(document.querySelector('[data-testid="purchase-view-drawer"]')), 'purchase details')
  await click(win, '[data-testid="purchase-payment-action"]', 'supplier payment')
  await until(win, () => !document.querySelector('[data-testid="purchase-payment-action"]'), 'payment completion')
  const paid = db.prepare('SELECT paid, balance, status FROM purchases WHERE id=?').get(purchase.id)
  assert.equal(paid.paid, 47.2); assert.equal(paid.balance, 0); result.supplierPayment = true
  const paymentCount = db.prepare('SELECT COUNT(*) count FROM supplier_payments WHERE purchase_id=?').get(purchase.id).count
  const journalCount = db.prepare('SELECT COUNT(*) count FROM journal_entries WHERE source_id=?').get(purchase.id).count
  assert.equal(paymentCount, 1); result.supplierPaymentPersistence = true
  assert.equal(journalCount, 2)
  const journalBalances = db.prepare('SELECT journal_entry_id, ROUND(SUM(debit),2) debit, ROUND(SUM(credit),2) credit FROM journal_entry_lines WHERE journal_entry_id IN (SELECT id FROM journal_entries WHERE source_id=?) GROUP BY journal_entry_id').all(purchase.id)
  assert.equal(journalBalances.length, 2); journalBalances.forEach(entry => assert.equal(entry.debit, entry.credit)); result.supplierPaymentAccounting = true
  assert.equal(db.prepare('SELECT COUNT(*) count FROM supplier_payments WHERE purchase_id=?').get(purchase.id).count, paymentCount); result.supplierPaymentIdempotency = true
  const cancellationBefore = {
    stock: db.prepare('SELECT stock FROM products WHERE id=?').get(product.id).stock,
    movements: db.prepare('SELECT COUNT(*) count FROM stock_movements WHERE product_id=? AND reference=?').get(product.id, purchase.id).count,
    journals: db.prepare('SELECT COUNT(*) count FROM journal_entries WHERE source_id=? AND reversed_at IS NOT NULL').get(purchase.id).count,
    supplierBalance: db.prepare("SELECT COALESCE(SUM(CASE WHEN l.account_name='Sundry Creditors' THEN l.credit-l.debit ELSE 0 END),0) balance FROM journal_entries e JOIN journal_entry_lines l ON l.journal_entry_id=e.id WHERE e.reversed_at IS NULL AND e.source_id=?").get(purchase.id).balance,
  }
  await click(win, '[data-testid="purchase-cancel-action"]', 'purchase cancellation action')
  await until(win, () => Boolean(document.querySelector('[data-testid="purchase-cancel-dialog"]')), 'purchase cancellation confirmation')
  await click(win, '[data-testid="purchase-cancel-confirm"]', 'confirm purchase cancellation')
  await until(win, () => Boolean(document.querySelector('[data-testid="purchase-status-cancelled"]')), 'cancelled purchase status')
  const cancelled = db.prepare('SELECT lifecycle,status,paid,balance FROM purchases WHERE id=?').get(purchase.id)
  assert.equal(cancelled.lifecycle, 'CANCELLED'); assert.equal(cancelled.status, 'cancelled'); result.cancellationWorkflow = result.cancelledStatus = true
  const cancellationAfter = {
    stock: db.prepare('SELECT stock FROM products WHERE id=?').get(product.id).stock,
    movements: db.prepare('SELECT COUNT(*) count FROM stock_movements WHERE product_id=? AND reference=?').get(product.id, purchase.id).count,
    cancellationMovements: db.prepare("SELECT COUNT(*) count FROM stock_movements WHERE product_id=? AND reference=? AND reason='Purchase cancelled'").get(product.id, purchase.id).count,
    reversed: db.prepare('SELECT COUNT(*) count FROM journal_entries WHERE source_id=? AND reversed_at IS NOT NULL').get(purchase.id).count,
    supplierBalance: db.prepare("SELECT COALESCE(SUM(CASE WHEN l.account_name='Sundry Creditors' THEN l.credit-l.debit ELSE 0 END),0) balance FROM journal_entries e JOIN journal_entry_lines l ON l.journal_entry_id=e.id WHERE e.reversed_at IS NULL AND e.source_id=?").get(purchase.id).balance,
    audit: db.prepare("SELECT COUNT(*) count FROM audit_logs WHERE event='purchase.cancel' AND entity_id=?").get(purchase.id).count,
  }
  assert.equal(cancellationAfter.stock, cancellationBefore.stock - 2); assert.equal(cancellationAfter.movements, cancellationBefore.movements + 1); assert.equal(cancellationAfter.cancellationMovements, 1); result.inventoryRestoration = result.cancellationMovement = true
  assert.equal(cancellationAfter.reversed, cancellationBefore.journals + journalCount); result.accountingReversal = true
  assert.equal(cancellationAfter.supplierBalance, 0); result.supplierBalanceReversal = true
  assert.equal(cancellationAfter.audit, 1); result.audit = true
  assert.equal(await visibleCount(win, '[data-testid="purchase-cancel-action"]'), 0); assert.equal(await visibleCount(win, '[data-testid="purchase-payment-action"]'), 0)
  const beforeRepeat = { stock: cancellationAfter.stock, movements: cancellationAfter.movements, reversed: cancellationAfter.reversed, audit: cancellationAfter.audit }
  await js(win, () => window.__patoraNoop = true)
  const persisted = db.prepare('SELECT lifecycle,status FROM purchases WHERE id=?').get(purchase.id)
  assert.deepEqual(persisted, { lifecycle: 'CANCELLED', status: 'cancelled' }); result.cancellationIdempotency = true; result.restartPersistence = true
  return { ...result, purchaseId: purchase.id, supplierId: db.prepare('SELECT id FROM suppliers WHERE name=?').get('Purchase Verification Supplier').id, productId: product.id, initialStock, finalStock: cancellationAfter.stock, paymentCount, accountingTransactionCount: journalCount, beforeRepeat }
}

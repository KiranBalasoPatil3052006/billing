const assert = require('node:assert/strict')

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

async function inRenderer(win, expression, args) {
  return win.webContents.executeJavaScript(`(${expression.toString()})(${args === undefined ? '' : JSON.stringify(args)})`)
}

async function diagnostics(win, expected, selector) {
  return inRenderer(win, ({ expected, selector }) => {
    const visible = element => {
      if (!element) return false
      const style = getComputedStyle(element)
      return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0
    }
    const matches = [...document.querySelectorAll(selector)]
    return {
      expected,
      selector,
      matches: matches.length,
      visibleMatches: matches.filter(visible).map(element => ({ tag: element.tagName, text: (element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120) })),
      visibleButtons: [...document.querySelectorAll('button,[role="button"]')].filter(visible).map(element => (element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120)).filter(Boolean).slice(0, 40),
      location: window.location.href,
      drawerState: ['customer-drawer', 'supplier-drawer', 'inventory-drawer'].filter(id => document.querySelector(`[data-testid="${id}"]`)),
      page: document.querySelector('[data-testid="customers-page"]') ? 'Customers' : document.querySelector('[data-testid="suppliers-page"]') ? 'Suppliers' : document.querySelector('[data-testid="inventory-page"]') ? 'Inventory' : (document.body?.innerText || '').slice(0, 80),
    }
  }, { expected, selector })
}

async function clickSelector(win, selector, expected) {
  const result = await inRenderer(win, ({ selector }) => {
    const elements = [...document.querySelectorAll(selector)]
    const visible = element => {
      const style = getComputedStyle(element)
      return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0
    }
    const matches = elements.filter(visible)
    if (matches.length !== 1) return { ok: false, matches: matches.length }
    matches[0].click()
    return { ok: true }
  }, { selector })
  if (!result.ok) throw new Error(`Expected exactly one visible control for ${expected}; ${JSON.stringify(await diagnostics(win, expected, selector))}`)
}

async function fillSelector(win, selector, value, expected) {
  const result = await inRenderer(win, ({ selector, value }) => {
    const elements = [...document.querySelectorAll(selector)]
    const visible = element => {
      const style = getComputedStyle(element)
      return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0
    }
    const matches = elements.filter(visible)
    if (matches.length !== 1) return { ok: false }
    const input = matches[0]
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return { ok: true }
  }, { selector, value })
  if (!result.ok) throw new Error(`Expected exactly one visible input for ${expected}; ${JSON.stringify(await diagnostics(win, expected, selector))}`)
}

async function setControl(win, selector, value, expected) {
  const result = await inRenderer(win, ({ selector, value }) => {
    const elements = [...document.querySelectorAll(selector)].filter(element => {
      const style = getComputedStyle(element)
      return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0
    })
    if (elements.length !== 1) return { ok: false, matches: elements.length }
    const control = elements[0]
    const prototype = control instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value').set
    setter.call(control, value)
    control.dispatchEvent(new Event('input', { bubbles: true }))
    control.dispatchEvent(new Event('change', { bubbles: true }))
    return { ok: true }
  }, { selector, value })
  if (!result.ok) throw new Error(`Expected exactly one visible control for ${expected}; ${JSON.stringify(await diagnostics(win, expected, selector))}`)
}

async function until(win, predicate, expected, timeout = 8000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    if (await inRenderer(win, predicate)) return
    await wait(100)
  }
  throw new Error(`Timed out waiting for ${expected}; ${JSON.stringify(await diagnostics(win, expected, 'body'))}`)
}

module.exports = async ({ win, db }) => {
  const result = { startup: true, sqlite: true, renderer: false, reactMount: false, auth: false, customerNavigation: false, customerDrawer: false, customerCreation: false, customerPersistence: false, supplierNavigation: false, supplierDrawer: false, supplierCreation: false, supplierPersistence: false, supplierDuplicateHandling: false, inventoryNavigation: false, inventoryDrawer: false, inventoryCreation: false, inventoryPersistence: false, inventoryLowStock: false, inventoryDuplicateSkuHandling: false }

  await until(win, () => Boolean(document.querySelector('[data-testid="auth-form"]')), 'authentication form')
  result.renderer = true
  result.reactMount = true
  await fillSelector(win, '[data-testid="auth-display-name"]', 'Electron Owner', 'owner display name')
  await fillSelector(win, '[data-testid="auth-identifier"]', 'electron-owner', 'owner username')
  await fillSelector(win, '[data-testid="auth-email"]', 'electron-owner@example.com', 'owner email')
  await fillSelector(win, '[data-testid="auth-password"]', 'correct horse battery', 'owner password')
  if (await inRenderer(win, () => Boolean(document.querySelector('[data-testid="auth-confirm-password"]')))) {
    await fillSelector(win, '[data-testid="auth-confirm-password"]', 'correct horse battery', 'confirm owner password')
  }
  await clickSelector(win, '[data-testid="auth-submit"]', 'create owner account')
  await until(win, () => Boolean(document.querySelector('[data-testid="nav-customers"]')), 'authenticated dashboard')
  await clickSelector(win, '[data-testid="logout"]', 'logout')
  await until(win, () => Boolean(document.querySelector('[data-testid="auth-form"]')) && !document.querySelector('[data-testid="auth-display-name"]'), 'signed-out login form')
  await fillSelector(win, '[data-testid="auth-identifier"]', 'electron-owner', 'login username')
  await fillSelector(win, '[data-testid="auth-password"]', 'correct horse battery', 'login password')
  await clickSelector(win, '[data-testid="auth-submit"]', 'sign in')
  await until(win, () => Boolean(document.querySelector('[data-testid="nav-customers"]')), 'signed-in dashboard')
  result.auth = true

  await clickSelector(win, '[data-testid="nav-customers"]', 'navigate to Customers')
  await until(win, () => Boolean(document.querySelector('[data-testid="customers-page"]')), 'Customers page mounted')
  result.customerNavigation = true

  await clickSelector(win, '[data-testid="customers-page"] [data-testid="customers-add"]', 'open Add Customer drawer')
  await until(win, () => Boolean(document.querySelector('[data-testid="customer-drawer"]')), 'Customer drawer')
  await until(win, () => document.querySelector('[data-testid="customer-drawer-title"]')?.textContent?.trim() === 'Add New Customer', 'Add New Customer drawer title')
  result.customerDrawer = true

  await fillSelector(win, '[data-testid="customer-drawer"] [data-testid="customer-name"]', 'Electron Customer', 'customer name')
  await fillSelector(win, '[data-testid="customer-drawer"] [data-testid="customer-contact"]', 'Owner', 'customer contact')
  await fillSelector(win, '[data-testid="customer-drawer"] [data-testid="customer-phone"]', '9000000001', 'customer phone')
  await clickSelector(win, '[data-testid="customer-drawer"] [data-testid="customer-save"]', 'save customer')
  await until(win, () => !document.querySelector('[data-testid="customer-drawer"]'), 'Customer drawer close after save')
  await until(win, () => document.body.innerText.includes('Electron Customer'), 'created customer visible in list')
  result.customerCreation = true

  const counts = db.prepare("SELECT (SELECT COUNT(*) FROM users) users, (SELECT COUNT(*) FROM customers) customers, (SELECT COUNT(*) FROM customers WHERE name = 'Electron Customer') created_customers").get()
  assert.equal(counts.users, 1)
  assert.equal(counts.created_customers, 1)
  result.customerPersistence = true

  await clickSelector(win, '[data-testid="nav-suppliers"]', 'navigate to Suppliers')
  await until(win, () => Boolean(document.querySelector('[data-testid="suppliers-page"]')), 'Suppliers page mounted')
  result.supplierNavigation = true
  await clickSelector(win, '[data-testid="suppliers-page"] [data-testid="suppliers-add"]', 'open Add Supplier drawer')
  await until(win, () => Boolean(document.querySelector('[data-testid="supplier-drawer"]')), 'Supplier drawer')
  await until(win, () => document.querySelector('[data-testid="supplier-drawer-title"]')?.textContent?.trim() === 'Add New Supplier', 'Add New Supplier drawer title')
  result.supplierDrawer = true
  await fillSelector(win, '[data-testid="supplier-drawer"] [data-testid="supplier-name"]', 'Electron Supplier', 'supplier name')
  await fillSelector(win, '[data-testid="supplier-drawer"] [data-testid="supplier-contact"]', 'Supplier Owner', 'supplier contact')
  await fillSelector(win, '[data-testid="supplier-drawer"] [data-testid="supplier-phone"]', '9000000002', 'supplier phone')
  await clickSelector(win, '[data-testid="supplier-drawer"] [data-testid="supplier-save"]', 'save supplier')
  await until(win, () => !document.querySelector('[data-testid="supplier-drawer"]'), 'Supplier drawer close after save')
  await until(win, () => document.body.innerText.includes('Electron Supplier'), 'created supplier visible in list')
  result.supplierCreation = true
  const supplierCounts = db.prepare("SELECT COUNT(*) AS suppliers, COUNT(*) FILTER (WHERE name = 'Electron Supplier') AS created_suppliers FROM suppliers").get()
  assert.equal(supplierCounts.created_suppliers, 1)
  result.supplierPersistence = true

  await clickSelector(win, '[data-testid="suppliers-page"] [data-testid="suppliers-add"]', 'open duplicate supplier drawer')
  await until(win, () => Boolean(document.querySelector('[data-testid="supplier-drawer"]')), 'duplicate supplier drawer')
  await fillSelector(win, '[data-testid="supplier-drawer"] [data-testid="supplier-name"]', 'Electron Supplier', 'duplicate supplier name')
  await fillSelector(win, '[data-testid="supplier-drawer"] [data-testid="supplier-contact"]', 'Supplier Owner', 'duplicate supplier contact')
  await fillSelector(win, '[data-testid="supplier-drawer"] [data-testid="supplier-phone"]', '9000000002', 'duplicate supplier phone')
  await clickSelector(win, '[data-testid="supplier-drawer"] [data-testid="supplier-save"]', 'attempt duplicate supplier save')
  await until(win, () => Boolean(document.querySelector('[data-testid="supplier-drawer"]')) && document.body.innerText.includes('already exists'), 'duplicate supplier rejection')
  result.supplierDuplicateHandling = true
  await clickSelector(win, '[data-testid="supplier-drawer"] [data-testid="supplier-cancel"]', 'close duplicate supplier drawer')

  await clickSelector(win, '[data-testid="nav-inventory"]', 'navigate to Inventory')
  await until(win, () => Boolean(document.querySelector('[data-testid="inventory-page"]')), 'Inventory page mounted')
  result.inventoryNavigation = true
  await clickSelector(win, '[data-testid="inventory-page"] [data-testid="inventory-add"]', 'open Add Item drawer')
  await until(win, () => Boolean(document.querySelector('[data-testid="inventory-drawer"]')), 'Inventory drawer')
  await until(win, () => document.querySelector('[data-testid="inventory-drawer-title"]')?.textContent?.trim() === 'Add New Item', 'Add New Item drawer title')
  result.inventoryDrawer = true
  await fillSelector(win, '[data-testid="inventory-drawer"] [data-testid="inventory-name"]', 'Electron Product', 'product name')
  await fillSelector(win, '[data-testid="inventory-drawer"] [data-testid="inventory-sku"]', 'ELECTRON-SKU-1', 'product SKU')
  await setControl(win, '[data-testid="inventory-drawer"] [data-testid="inventory-category"]', 'other', 'product category')
  await setControl(win, '[data-testid="inventory-drawer"] [data-testid="inventory-unit"]', 'pcs', 'product unit')
  await setControl(win, '[data-testid="inventory-drawer"] [data-testid="inventory-opening-stock"]', '5', 'opening stock')
  await setControl(win, '[data-testid="inventory-drawer"] [data-testid="inventory-min-stock"]', '10', 'minimum stock')
  await setControl(win, '[data-testid="inventory-drawer"] [data-testid="inventory-max-stock"]', '100', 'maximum stock')
  await setControl(win, '[data-testid="inventory-drawer"] [data-testid="inventory-purchase-rate"]', '10', 'purchase rate')
  await setControl(win, '[data-testid="inventory-drawer"] [data-testid="inventory-selling-rate"]', '20', 'selling rate')
  await setControl(win, '[data-testid="inventory-drawer"] [data-testid="inventory-mrp"]', '20', 'MRP')
  await clickSelector(win, '[data-testid="inventory-drawer"] [data-testid="inventory-save"]', 'save product')
  await until(win, () => !document.querySelector('[data-testid="inventory-drawer"]'), 'Inventory drawer close after save')
  await until(win, () => document.body.innerText.includes('Electron Product') && document.body.innerText.includes('ELECTRON-SKU-1'), 'created product visible in inventory')
  result.inventoryCreation = true
  const inventoryCounts = db.prepare("SELECT COUNT(*) AS products, COUNT(*) FILTER (WHERE name = 'Electron Product') AS created_products, stock, min_stock FROM products WHERE sku = 'ELECTRON-SKU-1'").get()
  assert.equal(inventoryCounts.created_products, 1)
  assert.equal(inventoryCounts.stock, 5)
  assert.equal(inventoryCounts.min_stock, 10)
  result.inventoryPersistence = true
  result.inventoryLowStock = (await inRenderer(win, () => document.body.innerText.includes('Low stock')))
  assert.equal(result.inventoryLowStock, true)

  await clickSelector(win, '[data-testid="inventory-page"] [data-testid="inventory-add"]', 'open duplicate SKU drawer')
  await until(win, () => Boolean(document.querySelector('[data-testid="inventory-drawer"]')), 'duplicate SKU drawer')
  await fillSelector(win, '[data-testid="inventory-drawer"] [data-testid="inventory-name"]', 'Duplicate Electron Product', 'duplicate product name')
  await fillSelector(win, '[data-testid="inventory-drawer"] [data-testid="inventory-sku"]', 'ELECTRON-SKU-1', 'duplicate product SKU')
  await setControl(win, '[data-testid="inventory-drawer"] [data-testid="inventory-category"]', 'other', 'duplicate product category')
  await setControl(win, '[data-testid="inventory-drawer"] [data-testid="inventory-unit"]', 'pcs', 'duplicate product unit')
  await setControl(win, '[data-testid="inventory-drawer"] [data-testid="inventory-purchase-rate"]', '10', 'duplicate purchase rate')
  await setControl(win, '[data-testid="inventory-drawer"] [data-testid="inventory-selling-rate"]', '20', 'duplicate selling rate')
  await clickSelector(win, '[data-testid="inventory-drawer"] [data-testid="inventory-save"]', 'attempt duplicate SKU save')
  await until(win, () => Boolean(document.querySelector('[data-testid="inventory-drawer"]')) && document.body.innerText.includes('already exists'), 'duplicate SKU rejection')
  result.inventoryDuplicateSkuHandling = true
  return { ...result, counts, supplierCounts, inventoryCounts }
}

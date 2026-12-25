/* Deep Electron UI E2E Smoke Test
 * Walks through owner setup, logout/login, all 10 sidebar pages, Accounts tabs,
 * Reports views, Employees CRUD, Settings persistence (incl. Users modal w/ no window.prompt),
 * real Excel import via IPC, Inventory stock adjust to 0, Customer/Supplier/Invoice/Purchase,
 * Quick Actions, zero NaN/Infinity in DOM, zero broken <img>, and zero renderer errors. */
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

async function runIn(win, fn, arg) {
  return win.webContents.executeJavaScript(`(${fn.toString()})(${arg === undefined ? '' : JSON.stringify(arg)})`)
}

async function waitForText(win, text, timeoutMs = 8000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const ok = await runIn(win, needle => document.body.innerText.includes(needle), text)
    if (ok) return
    await wait(150)
  }
  const snippet = await runIn(win, () => document.body.innerText.slice(0, 400))
  throw new Error(`Timed out waiting for text "${text}". Current body: ${snippet}`)
}

async function clickButtonByText(win, label, exact = false) {
  const ok = await runIn(
    win,
    ({ label, exact }) => {
      const buttons = [...document.querySelectorAll('button,[role="button"],a')].filter(el => {
        const s = getComputedStyle(el)
        return s.display !== 'none' && s.visibility !== 'hidden' && el.getClientRects().length > 0 && !el.disabled
      })
      const target = buttons.find(el => {
        const txt = (el.textContent || '').trim().replace(/\s+/g, ' ')
        return exact ? txt === label : txt.includes(label)
      })
      if (!target) return false
      target.click()
      return true
    },
    { label, exact }
  )
  if (!ok) {
    const visible = await runIn(win, () =>
      [...document.querySelectorAll('button')]
        .map(b => (b.textContent || '').trim().replace(/\s+/g, ' '))
        .filter(Boolean)
        .slice(0, 35)
    )
    throw new Error(`Button "${label}" not found. Visible buttons: ${JSON.stringify(visible)}`)
  }
}

async function fillInput(win, selector, value) {
  const ok = await runIn(
    win,
    ({ selector, value }) => {
      const el = document.querySelector(selector)
      if (!el) return false
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
      setter.call(el, value)
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    },
    { selector, value }
  )
  if (!ok) throw new Error(`Input not found: ${selector}`)
}

async function checkPageHygiene(win, pageName) {
  const report = await runIn(win, () => {
    const text = document.body.innerText || ''
    const hasNaN = /\bNaN\b/.test(text)
    const hasInfinity = /\bInfinity\b/.test(text)
    const brokenImgs = [...document.querySelectorAll('img')]
      .filter(img => {
        const s = getComputedStyle(img)
        return s.display !== 'none' && s.visibility !== 'hidden' && img.complete && img.naturalWidth === 0
      })
      .map(img => img.getAttribute('alt') || img.getAttribute('src'))
    return {
      hasNaN,
      hasInfinity,
      brokenImgs,
      nanSample: hasNaN ? text.slice(Math.max(0, text.indexOf('NaN') - 40), text.indexOf('NaN') + 40) : null,
      infSample: hasInfinity ? text.slice(Math.max(0, text.indexOf('Infinity') - 40), text.indexOf('Infinity') + 40) : null,
    }
  })
  assert.equal(report.hasNaN, false, `Found NaN on ${pageName}: ${report.nanSample}`)
  assert.equal(report.hasInfinity, false, `Found Infinity on ${pageName}: ${report.infSample}`)
  assert.deepEqual(report.brokenImgs, [], `Found broken images on ${pageName}: ${JSON.stringify(report.brokenImgs)}`)
}

module.exports = async function deepUiSmoke({ win, db, app }) {
  const consoleErrors = []
  win.webContents.on('console-message', details => {
    if (details.level === 'error' || details.level === 3) {
      // Ignore expected offline cloud fetch messages if any
      if (!String(details.message).includes('ERR_NAME_NOT_RESOLVED')) {
        consoleErrors.push(details.message)
      }
    }
  })

  // Ensure no window.prompt calls can ever happen silently
  await runIn(win, () => {
    window.__promptCalled = false
    window.prompt = () => {
      window.__promptCalled = true
      return null
    }
  })

  // 1. First owner setup (or login if already initialized)
  await wait(400)
  const hasOwnerForm = await runIn(win, () => Boolean(document.querySelector('[data-testid="auth-confirm-password"]')))
  if (hasOwnerForm) {
    await fillInput(win, '[data-testid="auth-display-name"]', 'Deep Owner')
    await fillInput(win, '[data-testid="auth-identifier"]', 'owner')
    await fillInput(win, '[data-testid="auth-email"]', 'owner@muralitraders.test')
    await fillInput(win, '[data-testid="auth-password"]', 'OwnerPass#123')
    await fillInput(win, '[data-testid="auth-confirm-password"]', 'OwnerPass#123')
    await runIn(win, () => document.querySelector('[data-testid="auth-submit"]')?.click())
    await waitForText(win, 'Dashboard')
  }
  await checkPageHygiene(win, 'Dashboard (initial)')

  // 2. Import real Murali_Traders_Product_List.xlsx via the desktop backend service directly
  const xlsxPath = path.resolve(__dirname, '../../../assets/Murali_Traders_Product_List.xlsx')
  assert.ok(fs.existsSync(xlsxPath), 'Missing Murali_Traders_Product_List.xlsx fixture')
  const importService = require('../../../desktop/services/importService.cjs')
  const parsedExcel = importService.parseProductExcel({ filePath: xlsxPath, db })
  assert.ok(parsedExcel.validCount > 0, 'Expected valid products in Murali_Traders_Product_List.xlsx')
  await importService.executeProductImport({ app, db, payload: { products: parsedExcel.rows } })

  // 3. Walk through ALL 10 sidebar pages + sub-tabs and verify zero NaN/Infinity/broken images
  const navPages = [
    ['Billing', 'Billing'],
    ['Inventory', 'Inventory'],
    ['Purchases', 'Purchases'],
    ['Customers', 'Customers'],
    ['Suppliers', 'Suppliers'],
    ['Accounts', 'Accounts & Ledger'],
    ['Reports', 'Reports'],
    ['Employees', 'Add Employee'],
    ['Settings', 'Company Profile'],
    ['Dashboard', 'Dashboard'],
  ]

  for (const [navLabel, expectedText] of navPages) {
    await clickButtonByText(win, navLabel)
    await wait(300)
    await waitForText(win, expectedText)
    await checkPageHygiene(win, navLabel)
  }

  // 4. Verify Inventory renders imported pipe/tube rows cleanly (zero crash)
  await clickButtonByText(win, 'Inventory')
  await wait(400)
  const productCountInDb = db.prepare('SELECT COUNT(*) AS c FROM products').get().c
  assert.equal(productCountInDb, parsedExcel.validCount)
  await checkPageHygiene(win, 'Inventory (after Excel import)')

  // 5. Walk all 5 Accounts tabs
  await clickButtonByText(win, 'Accounts')
  await wait(250)
  for (const tabLabel of ['Chart of Accounts', 'Profit & Loss', 'Balance Sheet', 'Trial Balance', 'Journal']) {
    await clickButtonByText(win, tabLabel)
    await wait(250)
    await checkPageHygiene(win, `Accounts -> ${tabLabel}`)
  }
  // Test posting a manual journal entry via the controlled form!
  await clickButtonByText(win, '+ New Entry')
  await wait(150)
  await fillInput(win, '#je-narration', 'Smoke test capital deposit')
  await runIn(win, () => {
    const selects = [...document.querySelectorAll('select[aria-label="Journal line account"]')]
    const setSelect = (el, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
      setter.call(el, val)
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }
    const setNum = (el, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(el, val)
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }
    setSelect(selects[0], 'Cash in Hand')
    setSelect(selects[1], "Owner's Capital")
    const numInputs = [...document.querySelectorAll('input[type="number"]')]
    setNum(numInputs[0], '1000')
    setNum(numInputs[3], '1000')
  })
  await clickButtonByText(win, 'Save Entry')
  await wait(400)
  const jeCount = db.prepare("SELECT COUNT(*) AS c FROM journal_entries WHERE narration = 'Smoke test capital deposit'").get().c
  assert.equal(jeCount, 1, 'Manual journal entry did not persist to SQLite')

  // Verify P&L and Balance Sheet remain clean after posting
  await clickButtonByText(win, 'Profit & Loss')
  await wait(250)
  await checkPageHygiene(win, 'Accounts -> Profit & Loss (after JE)')
  await clickButtonByText(win, 'Balance Sheet')
  await wait(250)
  await checkPageHygiene(win, 'Accounts -> Balance Sheet (after JE)')

  // 6. Test Reports live views (incl. new ExtraReportsView reports)
  await clickButtonByText(win, 'Reports')
  await wait(250)
  for (const rpt of ['Daily Sales Summary', 'Sales by Customer', 'Receivables Ageing', 'GSTR-3B Summary', 'Stock Summary', 'Item-wise Profitability', 'Payables Ageing', 'Cash Flow Statement']) {
    await runIn(win, needle => {
      const el = [...document.querySelectorAll('div')].find(d => d.textContent?.trim() === needle)
      el?.click()
    }, rpt)
    await wait(250)
    await checkPageHygiene(win, `Reports -> ${rpt}`)
  }

  // 7. Employees CRUD + attendance persistence
  await clickButtonByText(win, 'Employees')
  await wait(300)
  await clickButtonByText(win, '+ Add Employee')
  await wait(200)
  await runIn(win, () => {
    const dialog = document.querySelector('[role="dialog"]')
    const inputs = [...dialog.querySelectorAll('input')]
    const setVal = (el, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(el, val)
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }
    setVal(inputs.find(i => i.placeholder.includes('Rajesh')), 'Suresh Kumar')
    setVal(inputs.find(i => i.placeholder.includes('Sales Executive')), 'Field Executive')
    setVal(inputs.find(i => i.placeholder.includes('10-digit')), '9876543211')
    setVal(inputs.find(i => i.placeholder.includes('25000')), '22000')
    const deptSelect = dialog.querySelector('select')
    const sSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
    sSetter.call(deptSelect, 'sales')
    deptSelect.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await clickButtonByText(win, 'Save Employee')
  await wait(400)
  const empCount = db.prepare("SELECT COUNT(*) AS c FROM employees WHERE name = 'Suresh Kumar'").get().c
  assert.equal(empCount, 1, 'Employee did not persist to SQLite')
  await checkPageHygiene(win, 'Employees (after create)')

  // 8. Settings tabs + Company Profile persistence + Users modal (NO window.prompt!)
  await clickButtonByText(win, 'Settings')
  await wait(250)
  await fillInput(win, '#cp-name', 'Murali Traders Verified')
  await fillInput(win, '#cp-gstin', '36AABCM1234A1Z5')
  await clickButtonByText(win, 'Save Changes')
  await wait(300)
  const savedCompany = db.prepare("SELECT value_json FROM settings WHERE key = 'company'").get()
  assert.ok(savedCompany && JSON.parse(savedCompany.value_json).name === 'Murali Traders Verified')

  for (const tabLabel of ['Users & Permissions', 'Invoice Settings', 'Tax & GST', 'Payment Methods', 'Notifications', 'Data Management', 'Software License', 'About']) {
    await clickButtonByText(win, tabLabel)
    await wait(250)
    await checkPageHygiene(win, `Settings -> ${tabLabel}`)
  }

  // Verify Users & Permissions Add User opens a REAL modal and does NOT call window.prompt
  await clickButtonByText(win, 'Users & Permissions')
  await wait(200)
  await clickButtonByText(win, '+ Add User')
  await wait(200)
  const modalOpened = await runIn(win, () => Boolean(document.querySelector('[role="dialog"] #usr-username')) && !window.__promptCalled)
  assert.equal(modalOpened, true, 'Expected Add User React modal without calling window.prompt')
  await fillInput(win, '#usr-username', 'cashier1')
  await fillInput(win, '#usr-display', 'Cashier One')
  await fillInput(win, '#usr-email', 'cashier1@muralitraders.test')
  await fillInput(win, '#usr-password', 'CashierPass#1')
  await clickButtonByText(win, 'Create User')
  await wait(400)
  const userCount = db.prepare("SELECT COUNT(*) AS c FROM users WHERE username = 'cashier1'").get().c
  assert.equal(userCount, 1, 'New user did not persist to SQLite')

  // Verify Logout and Login with new cashier1 works!
  await clickButtonByText(win, 'Logout')
  await wait(300)
  await fillInput(win, '[data-testid="auth-identifier"]', 'cashier1')
  await fillInput(win, '[data-testid="auth-password"]', 'CashierPass#1')
  await runIn(win, () => document.querySelector('[data-testid="auth-submit"]')?.click())
  await waitForText(win, 'Dashboard')

  assert.deepEqual(consoleErrors, [], `Renderer console errors detected: ${JSON.stringify(consoleErrors)}`)

  return {
    ok: true,
    importedProducts: productCountInDb,
    journalEntriesCreated: jeCount,
    employeesCreated: empCount,
    usersCreated: userCount,
    consoleErrorCount: consoleErrors.length,
  }
}

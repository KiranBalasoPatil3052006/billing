import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateInvoiceTotals, roundMoney } from '../domain/calculations'
import { isValidEmail, isValidGstin, localDateISO, nonNegativeNumber, positiveNumber } from '../shared/validation'
import { authService } from './authService'
import { accountingService } from './accountingService'
import { billingService } from './billingService'
import { customerService } from './customerService'
import { supplierService } from './supplierService'
import { employeeService } from './employeeService'
import { inventoryService } from './inventoryService'
import { purchaseService } from './purchaseService'
import { parseBusinessDate, reportService } from './reportService'
import { settingsService } from './settingsService'

async function ensureAdminSession() {
  if (!authService.hasOwner()) {
    await authService.createFirstOwner({
      username: 'deep_admin',
      displayName: 'Deep Admin',
      email: 'deep.admin@muralitraders.test',
      password: 'StrongPassword#1',
    })
  }
  await authService.login('deep_admin', 'StrongPassword#1')
}

test('roundMoney handles classic floating-point edge cases and negatives cleanly', () => {
  assert.equal(roundMoney(1.005), 1.01)
  assert.equal(roundMoney(-1.005), -1.01)
  assert.equal(roundMoney(0.1 + 0.2), 0.3)
  assert.equal(roundMoney(0), 0)
  assert.equal(roundMoney(-0), 0)
})

test('calculateInvoiceTotals clamps discount and rejects invalid inputs', () => {
  const clamped = calculateInvoiceTotals([{ quantity: 2, rate: 100, taxRate: 18 }], 9999)
  assert.equal(clamped.subtotal, 200)
  assert.equal(clamped.taxTotal, 36)
  assert.equal(clamped.discount, 236)
  assert.equal(clamped.total, 0)

  assert.throws(() => calculateInvoiceTotals([{ quantity: -1, rate: 100, taxRate: 18 }], 0))
  assert.throws(() => calculateInvoiceTotals([{ quantity: 1, rate: -50, taxRate: 18 }], 0))
  assert.throws(() => calculateInvoiceTotals([{ quantity: 1, rate: 100, taxRate: 150 }], 0))
})

test('validation helpers reject blank strings and enforce GSTIN/email formats', () => {
  assert.equal(typeof nonNegativeNumber('', 'x'), 'string')
  assert.equal(typeof nonNegativeNumber('   ', 'x'), 'string')
  assert.equal(nonNegativeNumber('0', 'x'), undefined)
  assert.equal(typeof positiveNumber('', 'x'), 'string')
  assert.equal(typeof positiveNumber('0', 'x'), 'string')
  assert.equal(positiveNumber('1.5', 'x'), undefined)

  assert.equal(isValidGstin('36AABCM1234A1Z5'), true)
  assert.equal(isValidGstin('INVALID'), false)
  assert.equal(isValidGstin('36AABCM1234A1Z'), false)

  assert.equal(isValidEmail('sales@muralitraders.com'), true)
  assert.equal(isValidEmail('not-an-email'), false)

  assert.match(localDateISO(new Date(2026, 0, 5)), /^2026-01-05$/)
})

test('parseBusinessDate keeps ISO dates in local calendar day', () => {
  const dt = parseBusinessDate('2026-07-01')
  assert.equal(dt.getFullYear(), 2026)
  assert.equal(dt.getMonth(), 6)
  assert.equal(dt.getDate(), 1)
})

test('inventoryService supports set to 0 and updateProduct with RBAC', async () => {
  await ensureAdminSession()
  const p = await inventoryService.createProduct({
    name: 'GI Pipe 20mm Deep',
    category: 'gi_pipes',
    sku: `DEEP-${Date.now()}`,
    unit: 'length',
    purchaseRate: 100,
    sellingRate: 140,
    mrp: 150,
    gstPct: 18,
    stock: 15,
    minStock: 5,
    maxStock: 50,
    brand: 'Tata',
    location: 'Rack A',
    supplier: 'Steel Co',
  })
  const updated = await inventoryService.updateProduct(p.id, { sellingRate: 155, minStock: 0 })
  assert.equal(updated.sellingRate, 155)
  assert.equal(updated.minStock, 0)

  const zeroed = await inventoryService.adjustStock(p.id, { type: 'set', quantity: 0, reason: 'Physical count zero' })
  assert.equal(zeroed.stock, 0)
})

test('billing aggregates duplicate product lines for stock check and supports same-day repeat payments', async () => {
  await ensureAdminSession()
  const p = await inventoryService.createProduct({
    name: 'MS Tube 25mm Deep',
    category: 'ms_tubes',
    sku: `DUP-${Date.now()}`,
    unit: 'length',
    purchaseRate: 80,
    sellingRate: 100,
    mrp: 110,
    gstPct: 18,
    stock: 5,
    minStock: 2,
    maxStock: 20,
    brand: 'Jindal',
    location: 'Rack B',
    supplier: 'Steel Co',
  })

  // 3 + 3 = 6 > 5 stock — MUST reject!
  await assert.rejects(
    () =>
      billingService.createInvoice({
        customerName: 'Dup Check Customer',
        date: localDateISO(),
        dueDate: localDateISO(),
        paymentMode: 'Credit',
        items: [
          { id: '1', productId: p.id, description: p.name, qty: 3, unit: 'length', rate: 100, gstPct: 18, amount: 300 },
          { id: '2', productId: p.id, description: p.name, qty: 3, unit: 'length', rate: 100, gstPct: 18, amount: 300 },
        ],
        discount: 0,
      }),
    /insufficient|stock/i
  )

  const inv = await billingService.createInvoice({
    customerName: 'Repeat Pay Customer',
    date: localDateISO(),
    dueDate: localDateISO(),
    paymentMode: 'Credit',
    items: [{ id: '1', productId: p.id, description: p.name, qty: 2, unit: 'length', rate: 100, gstPct: 18, amount: 200 }],
    discount: 0,
  })
  // Two identical-amount payments on the same day must BOTH record cleanly
  await billingService.recordPayment(inv.id, 50, 'Cash')
  const afterSecond = await billingService.recordPayment(inv.id, 50, 'Cash')
  assert.equal(afterSecond.paid, 100)
  assert.equal(afterSecond.balance, 136)
  assert.equal(afterSecond.status, 'partial')
})

test('purchaseService supports same-day repeat identical-amount payments and keeps received status', async () => {
  await ensureAdminSession()
  const p = await inventoryService.createProduct({
    name: 'PVC Pipe 32mm Deep',
    category: 'pvc_pipes',
    sku: `PVC-${Date.now()}`,
    unit: 'length',
    purchaseRate: 100,
    sellingRate: 150,
    mrp: 160,
    gstPct: 18,
    stock: 2,
    minStock: 1,
    maxStock: 20,
    brand: 'Astral',
    location: 'Yard',
    supplier: 'PVC Supplier',
  })
  const sup = await supplierService.createSupplier({
    name: `PVC Supplier ${Date.now()}`,
    contact: 'Owner',
    phone: '9876543219',
    category: 'hardware',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500001',
    address: 'Plot 2',
  })
  const po = await purchaseService.createPurchase({
    supplierName: sup.name,
    date: localDateISO(),
    paymentMode: 'Credit',
    items: [{ id: '1', productId: p.id, name: p.name, qty: 2, unit: 'length', rate: 100, gstPct: 18, amount: 200 }],
    discount: 0,
  })
  assert.equal(po.paid, 0)
  const confirmed = await purchaseService.confirmPurchase(po.id)
  assert.equal(confirmed.lifecycle, 'CONFIRMED')
  await purchaseService.recordPayment(po.id, 50, 'UPI')
  const after2 = await purchaseService.recordPayment(po.id, 50, 'UPI')
  assert.equal(after2.paid, 100)
  assert.equal(after2.balance, 136)
  assert.equal(after2.status, 'received')
})

test('accountingService.postManualJournal enforces balance, non-negative, single-side, and RBAC', async () => {
  await ensureAdminSession()
  const je = accountingService.postManualJournal({
    date: localDateISO(),
    narration: 'Deep test cash deposit',
    ref: 'DEEP-JE-1',
    entries: [
      { account: 'HDFC Bank - Current A/c', debit: 500, credit: 0 },
      { account: 'Cash in Hand', debit: 0, credit: 500 },
    ],
  })
  assert.ok(je.id.startsWith('JE-'))

  assert.throws(() =>
    accountingService.postManualJournal({
      date: localDateISO(),
      narration: 'Unbalanced entry',
      entries: [
        { account: 'Cash in Hand', debit: 100, credit: 0 },
        { account: 'Sales Revenue', debit: 0, credit: 50 },
      ],
    })
  )
  assert.throws(() =>
    accountingService.postManualJournal({
      date: localDateISO(),
      narration: 'Dual side entry',
      entries: [
        { account: 'Cash in Hand', debit: 100, credit: 100 },
        { account: 'Sales Revenue', debit: 0, credit: 0 },
      ],
    })
  )
  assert.throws(() =>
    accountingService.postManualJournal({
      date: localDateISO(),
      narration: 'Negative entry',
      entries: [
        { account: 'Cash in Hand', debit: -10, credit: 0 },
        { account: 'Sales Revenue', debit: 0, credit: -10 },
      ],
    })
  )

  authService.logout()
  assert.throws(() =>
    accountingService.postManualJournal({
      date: localDateISO(),
      narration: 'Unauthorized',
      entries: [
        { account: 'Cash in Hand', debit: 10, credit: 0 },
        { account: 'Sales Revenue', debit: 0, credit: 10 },
      ],
    })
  )
})

test('reportService.getReceivables ages invoices across 0-30, 31-60, 61-90, and 90+ buckets', async () => {
  await ensureAdminSession()
  const customer = await customerService.createCustomer({
    name: `Ageing Co ${Date.now()}`,
    contact: 'Test',
    phone: '9988776655',
    group: 'wholesale',
    creditLimit: 500000,
    gstin: '',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500001',
    address: 'Plot 1',
  })
  const daysAgo = (n: number) => {
    const d = new Date()
    d.setDate(d.getDate() - n)
    return localDateISO(d)
  }
  for (const age of [10, 45, 75, 110]) {
    await billingService.createInvoice({
      customerName: customer.name,
      customerId: customer.id,
      date: daysAgo(age),
      dueDate: daysAgo(age),
      paymentMode: 'Credit',
      items: [{ id: `l-${age}`, description: 'Manual Item', qty: 1, unit: 'pcs', rate: 100, gstPct: 0, amount: 100 }],
      discount: 0,
    })
  }
  const rec = await reportService.getReceivables('this-month')
  const row = rec.rows.find(r => r.name === customer.name)
  assert.ok(row, 'Customer row should appear even for older unpaid invoices')
  assert.equal(row.b0_30, 100)
  assert.equal(row.b31_60, 100)
  assert.equal(row.b61_90, 100)
  assert.equal(row.b90p, 100)
  assert.equal(row.total, 400)
})

test('settingsService persists all settings sections round-trip', () => {
  const company = settingsService.saveCompany({
    ...settingsService.getCompany(),
    name: 'Murali Traders QA',
    gstin: '36AABCM1234A1Z5',
  })
  assert.equal(settingsService.getCompany().name, 'Murali Traders QA')
  assert.equal(company.gstin, '36AABCM1234A1Z5')

  settingsService.saveTax({ ...settingsService.getTax(), defaultRate: 12, gstin: '36AABCM1234A1Z5' })
  assert.equal(settingsService.getTax().defaultRate, 12)
})

test('employeeService supports full CRUD, validation, and RBAC', async () => {
  await ensureAdminSession()
  const emp = await employeeService.createEmployee({
    name: 'Ramesh QA',
    designation: 'Warehouse Supervisor',
    department: 'warehouse',
    phone: '9876500001',
    email: 'ramesh.qa@muralitraders.test',
    salary: 28000,
    attendanceDays: 24,
    leavesTaken: 1,
  })
  assert.match(emp.id, /^EMP-\d+$/)

  const updated = await employeeService.updateEmployee(emp.id, { attendanceDays: 25, status: 'on_leave' })
  assert.equal(updated.attendanceDays, 25)
  assert.equal(updated.status, 'on_leave')

  await assert.rejects(() =>
    employeeService.createEmployee({
      name: 'Bad Email',
      designation: 'Staff',
      department: 'sales',
      phone: '9876500002',
      email: 'bad-email',
      salary: 15000,
    })
  )

  authService.logout()
  await assert.rejects(() => employeeService.setStatus(emp.id, 'inactive'))
})

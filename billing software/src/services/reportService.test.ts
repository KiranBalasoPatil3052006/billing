import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseBusinessDate, reportService, windowForRange } from './reportService'

test('parses the display dates used by billing and filters the approved month windows', () => {
  const parsed = parseBusinessDate('14 Jul 2025')
  assert.equal(parsed.getFullYear(), 2025)
  assert.equal(parsed.getMonth(), 6)
  assert.equal(parsed.getDate(), 14)

  const now = new Date()
  const current = windowForRange('this-month')
  assert.equal(current.from.getFullYear(), now.getFullYear())
  assert.equal(current.from.getMonth(), now.getMonth())
  assert.equal(current.from.getDate(), 1)

  const last = windowForRange('last-month')
  const expectedLast = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  assert.equal(last.from.getFullYear(), expectedLast.getFullYear())
  assert.equal(last.from.getMonth(), expectedLast.getMonth())
  assert.equal(last.from.getDate(), 1)
})

test('sales report aggregates only active invoices and excludes drafts/cancellations', async () => {
  const report = await reportService.getSales('this-month')
  assert.ok(report.invoices.every(invoice => invoice.status !== 'cancelled' && invoice.status !== 'draft'))
  assert.equal(report.total, report.invoices.reduce((sum, invoice) => sum + invoice.total, 0))
  assert.equal(report.invoices.some(invoice => invoice.id === 'INV-2840'), false)
})

test('customer and receivables reports derive balances from invoice/accounting data', async () => {
  const [customers, receivables] = await Promise.all([reportService.getSalesByCustomer('this-month'), reportService.getReceivables('this-month')])
  assert.equal(customers.rows.reduce((sum, row) => sum + row.outstanding, 0), receivables.total)
  assert.ok(customers.rows.every(row => row.sales >= row.paid))
})

test('empty periods return zero-valued report aggregates', async () => {
  const report = await reportService.getSales('last-month')
  assert.deepEqual(report.daily, [])
  assert.equal(report.total, 0)
  assert.equal(report.gst, 0)
})

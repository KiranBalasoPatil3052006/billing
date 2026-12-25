import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculateInvoiceTotals, calculatePurchaseTotal, calculateStockAdjustment } from './calculations'

test('calculates invoice subtotal, GST, discount and total', () => {
  const result = calculateInvoiceTotals([
    { quantity: 2, rate: 100, taxRate: 18 },
    { quantity: 1, rate: 50, taxRate: 5 },
  ], 20)

  assert.equal(result.subtotal, 250)
  assert.equal(result.taxTotal, 38.5)
  assert.equal(result.discount, 20)
  assert.equal(result.total, 268.5)
})

test('calculates purchase total using the shared calculation', () => {
  assert.equal(calculatePurchaseTotal([{ quantity: 5, rate: 40, taxRate: 12 }], 10), 214)
})

test('calculates add, remove and set stock adjustments', () => {
  assert.deepEqual(calculateStockAdjustment({ type: 'add', quantity: 5, currentStock: 10 }), { resultingStock: 15, delta: 5 })
  assert.deepEqual(calculateStockAdjustment({ type: 'remove', quantity: 3, currentStock: 10 }), { resultingStock: 7, delta: -3 })
  assert.deepEqual(calculateStockAdjustment({ type: 'set', quantity: 20, currentStock: 10 }), { resultingStock: 20, delta: 10 })
})

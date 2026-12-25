import type { CalculableLine, InvoiceTotals, StockAdjustment, StockCalculation } from './types'

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0
  const sign = value < 0 ? -1 : 1
  return (sign * Math.round((Math.abs(value) + 1e-12) * 100)) / 100
}

function assertValidLine(line: CalculableLine): void {
  if (!Number.isFinite(line.quantity) || line.quantity < 0) {
    throw new Error('Line quantity must be a valid non-negative number.')
  }
  if (!Number.isFinite(line.rate) || line.rate < 0) {
    throw new Error('Line rate must be a valid non-negative number.')
  }
  if (!Number.isFinite(line.taxRate) || line.taxRate < 0 || line.taxRate > 100) {
    throw new Error('GST/tax rate must be between 0 and 100%.')
  }
}

export function calculateSubtotal(lines: readonly CalculableLine[]): number {
  return roundMoney(
    lines.reduce((sum, line) => {
      assertValidLine(line)
      return sum + line.quantity * line.rate
    }, 0)
  )
}

export function calculateTaxTotal(lines: readonly CalculableLine[]): number {
  return roundMoney(
    lines.reduce((sum, line) => {
      assertValidLine(line)
      return sum + line.quantity * line.rate * (line.taxRate / 100)
    }, 0)
  )
}

export function calculateInvoiceTotals(lines: readonly CalculableLine[], discount: number): InvoiceTotals {
  const subtotal = calculateSubtotal(lines)
  const taxTotal = calculateTaxTotal(lines)
  const rawDiscount = Number.isFinite(discount) ? discount : 0
  const safeDiscount = roundMoney(Math.max(0, Math.min(rawDiscount, subtotal + taxTotal)))
  const total = roundMoney(Math.max(0, subtotal + taxTotal - safeDiscount))

  return {
    subtotal,
    taxTotal,
    discount: safeDiscount,
    total,
  }
}

export function calculatePurchaseTotal(lines: readonly CalculableLine[], discount: number): number {
  return calculateInvoiceTotals(lines, discount).total
}

export function calculateStockAdjustment({ type, quantity, currentStock }: StockAdjustment): StockCalculation {
  const safeCurrentStock = Number.isFinite(currentStock) ? (currentStock as number) : 0
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new Error('Stock adjustment quantity must be a valid non-negative number.')
  }
  if (type === 'set') {
    return { resultingStock: roundMoney(quantity), delta: roundMoney(quantity - safeCurrentStock) }
  }

  const delta = type === 'add' ? quantity : -quantity
  return { resultingStock: roundMoney(safeCurrentStock + delta), delta: roundMoney(delta) }
}

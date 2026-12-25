import type { StockItem } from '../types/inventory'
import { calculateStockAdjustment, roundMoney } from '../domain/calculations'
import type { EntityId, StockAdjustment, StockMovementRecord } from '../domain/types'
import { escapeLike, sqliteAvailable, sqlExecute, sqlQuery, withSqliteTransaction } from '../persistence/sqliteHelpers'
import { localDateISO } from '../shared/validation'

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

export interface CreateProductInput {
  name: string
  sku: string
  brand: string
  category: StockItem['category']
  unit: StockItem['unit']
  purchaseRate: number
  sellingRate: number
  mrp: number
  gstPct: number
  stock?: number
  minStock: number
  maxStock: number
  location: string
  supplier: string
  description?: string
}

export interface InventoryRepository {
  listProducts(): StockItem[]
  getProduct(id: EntityId): StockItem | null
  searchProducts(query: string): StockItem[]
  createProduct(input: CreateProductInput): StockItem
  updateProduct(id: EntityId, changes: Partial<Omit<StockItem, 'id' | 'stock'>>): StockItem
  adjustStock(id: EntityId, adjustment: StockAdjustment): StockItem
  getStockQuantity(id: EntityId): number
  listStockMovements(productId?: EntityId): StockMovementRecord[]
  getLowStockProducts(): StockItem[]
}

function validateProductFields(input: {
  name?: string
  sku?: string
  purchaseRate?: number
  sellingRate?: number
  mrp?: number
  gstPct?: number
  stock?: number
  minStock?: number
  maxStock?: number
}) {
  if (input.name !== undefined && !input.name.trim()) throw new Error('Product name is required.')
  if (input.sku !== undefined && !input.sku.trim()) throw new Error('Product SKU is required.')
  if (input.purchaseRate !== undefined && (!Number.isFinite(input.purchaseRate) || input.purchaseRate < 0)) {
    throw new Error('Purchase rate must be a non-negative number.')
  }
  if (input.sellingRate !== undefined && (!Number.isFinite(input.sellingRate) || input.sellingRate < 0)) {
    throw new Error('Selling rate must be a non-negative number.')
  }
  if (input.mrp !== undefined && (!Number.isFinite(input.mrp) || input.mrp < 0)) {
    throw new Error('MRP must be a non-negative number.')
  }
  if (input.gstPct !== undefined && (!Number.isFinite(input.gstPct) || input.gstPct < 0 || input.gstPct > 100)) {
    throw new Error('GST % must be between 0 and 100.')
  }
  if (input.stock !== undefined && (!Number.isFinite(input.stock) || input.stock < 0)) {
    throw new Error('Opening stock cannot be negative.')
  }
  if (input.minStock !== undefined && (!Number.isFinite(input.minStock) || input.minStock < 0)) {
    throw new Error('Minimum stock cannot be negative.')
  }
  if (input.maxStock !== undefined && (!Number.isFinite(input.maxStock) || input.maxStock < 0)) {
    throw new Error('Maximum stock cannot be negative.')
  }
}

function nextProductId(ids: string[]): string {
  let max = 0
  for (const id of ids) {
    const match = id.match(/^ITM-(\d+)$/i)
    if (match) {
      const n = Number(match[1])
      if (Number.isFinite(n) && n > max) max = n
    }
  }
  return `ITM-${String(max + 1).padStart(3, '0')}`
}

function validateAdjustmentQuantity(adjustment: StockAdjustment) {
  if (!Number.isFinite(adjustment.quantity)) {
    throw new Error('Stock quantity must be a valid number.')
  }
  if (adjustment.type === 'set') {
    if (adjustment.quantity < 0) throw new Error('Stock count cannot be negative.')
  } else if (adjustment.quantity <= 0) {
    throw new Error('Stock quantity must be greater than zero.')
  }
}

export class InMemoryInventoryRepository implements InventoryRepository {
  private products: StockItem[]
  private movements: StockMovementRecord[] = []

  constructor(initialProducts: StockItem[] = []) {
    this.products = clone(initialProducts)
  }

  listProducts() {
    return clone(this.products)
  }

  getProduct(id: EntityId) {
    return clone(this.products.find(product => product.id === id) ?? null)
  }

  getStockQuantity(id: EntityId) {
    const product = this.products.find(entry => entry.id === id)
    if (!product) throw new Error('Product was not found.')
    return product.stock
  }

  searchProducts(query: string) {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return this.listProducts()
    return clone(
      this.products.filter(product =>
        [product.name, product.sku, product.brand].some(value => value.toLowerCase().includes(normalized))
      )
    )
  }

  createProduct(input: CreateProductInput) {
    validateProductFields(input)
    const sku = input.sku.trim()
    if (this.products.some(product => product.sku.toLowerCase() === sku.toLowerCase())) {
      throw new Error('A product with this SKU already exists.')
    }
    const product: StockItem = {
      ...input,
      name: input.name.trim(),
      sku,
      brand: input.brand.trim() || 'Generic',
      location: input.location.trim() || 'Main Store',
      supplier: input.supplier.trim() || 'Murali Traders',
      id: nextProductId(this.products.map(p => p.id)),
      stock: roundMoney(input.stock ?? 0),
      lastUpdated: localDateISO(),
      status: 'active',
    }
    this.products = [product, ...this.products]
    if (product.stock > 0) this.recordMovement(product.id, product.stock, 'purchase', 'Opening stock', 'Opening stock entry')
    return clone(product)
  }

  updateProduct(id: EntityId, changes: Partial<Omit<StockItem, 'id' | 'stock'>>) {
    const index = this.products.findIndex(product => product.id === id)
    if (index < 0) throw new Error('Product was not found.')
    validateProductFields(changes)
    if (changes.sku) {
      const sku = changes.sku.trim()
      if (this.products.some((p, i) => i !== index && p.sku.toLowerCase() === sku.toLowerCase())) {
        throw new Error('Another product already uses this SKU.')
      }
    }
    const current = this.products[index]
    const updated: StockItem = {
      ...current,
      ...changes,
      id: current.id,
      stock: current.stock,
      name: changes.name !== undefined ? changes.name.trim() : current.name,
      sku: changes.sku !== undefined ? changes.sku.trim() : current.sku,
      lastUpdated: localDateISO(),
    }
    this.products[index] = updated
    return clone(updated)
  }

  adjustStock(id: EntityId, adjustment: StockAdjustment) {
    const index = this.products.findIndex(product => product.id === id)
    if (index < 0) throw new Error('Product was not found.')
    validateAdjustmentQuantity(adjustment)
    const currentStock = this.products[index].stock
    const calculation = calculateStockAdjustment({ ...adjustment, currentStock })
    if (calculation.resultingStock < 0) {
      throw new Error(
        `Insufficient stock for ${this.products[index].name}. Available: ${currentStock} ${this.products[index].unit}.`
      )
    }
    this.products[index] = {
      ...this.products[index],
      stock: calculation.resultingStock,
      lastUpdated: localDateISO(),
    }
    const type = adjustment.type === 'remove' ? 'sale' : adjustment.type === 'add' ? 'purchase' : 'adjustment'
    this.recordMovement(id, calculation.delta, type, adjustment.reference, adjustment.reason)
    return clone(this.products[index])
  }

  listStockMovements(productId?: EntityId) {
    return clone(productId ? this.movements.filter(movement => movement.productId === productId) : this.movements)
  }

  getLowStockProducts() {
    return clone(this.products.filter(product => product.stock < product.minStock))
  }

  private recordMovement(
    productId: string,
    quantity: number,
    type: StockMovementRecord['type'],
    reference?: string,
    reason?: string
  ) {
    this.movements.unshift({
      id: `MOV-${crypto.randomUUID()}`,
      productId,
      quantity,
      type,
      reference,
      reason,
      date: new Date().toISOString(),
    })
  }
}

class SQLiteInventoryRepository extends InMemoryInventoryRepository {
  constructor() {
    super([])
  }

  listProducts() {
    return sqlQuery<Record<string, unknown>>('SELECT * FROM products ORDER BY rowid DESC').map(row => this.mapProduct(row))
  }

  getProduct(id: EntityId) {
    const row = sqlQuery<Record<string, unknown>>('SELECT * FROM products WHERE id = ?', [id])[0]
    return row ? this.mapProduct(row) : null
  }

  getStockQuantity(id: EntityId) {
    const product = this.getProduct(id)
    if (!product) throw new Error('Product was not found.')
    return product.stock
  }

  searchProducts(query: string) {
    const trimmed = query.trim()
    if (!trimmed) return this.listProducts()
    const q = `%${escapeLike(trimmed)}%`
    return sqlQuery<Record<string, unknown>>(
      "SELECT * FROM products WHERE name LIKE ? ESCAPE '\\' OR sku LIKE ? ESCAPE '\\' OR brand LIKE ? ESCAPE '\\' ORDER BY rowid DESC",
      [q, q, q]
    ).map(row => this.mapProduct(row))
  }

  createProduct(input: CreateProductInput) {
    validateProductFields(input)
    const sku = input.sku.trim()
    return withSqliteTransaction(() => {
      if (sqlQuery('SELECT id FROM products WHERE sku COLLATE NOCASE = ?', [sku]).length) {
        throw new Error('A product with this SKU already exists.')
      }
      const existingIds = sqlQuery<{ id: string }>('SELECT id FROM products').map(r => String(r.id))
      const product: StockItem = {
        ...input,
        id: nextProductId(existingIds),
        name: input.name.trim(),
        sku,
        brand: input.brand.trim() || 'Generic',
        location: input.location.trim() || 'Main Store',
        supplier: input.supplier.trim() || 'Murali Traders',
        stock: roundMoney(input.stock ?? 0),
        lastUpdated: localDateISO(),
        status: 'active',
      }
      sqlExecute(
        'INSERT INTO products (id, name, sku, brand, category, unit, purchase_rate, selling_rate, mrp, gst_pct, stock, min_stock, max_stock, location, supplier, description, status, last_updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          product.id,
          product.name,
          product.sku,
          product.brand,
          product.category,
          product.unit,
          product.purchaseRate,
          product.sellingRate,
          product.mrp,
          product.gstPct,
          product.stock,
          product.minStock,
          product.maxStock,
          product.location,
          product.supplier,
          product.description ?? null,
          product.status,
          product.lastUpdated,
        ]
      )
      if (product.stock > 0) {
        this.record(product.id, product.stock, 'purchase', 'Opening stock', 'Opening stock entry')
      }
      return product
    })
  }

  updateProduct(id: EntityId, changes: Partial<Omit<StockItem, 'id' | 'stock'>>) {
    validateProductFields(changes)
    return withSqliteTransaction(() => {
      const current = this.getProduct(id)
      if (!current) throw new Error('Product was not found.')
      const nextSku = changes.sku !== undefined ? changes.sku.trim() : current.sku
      if (
        changes.sku !== undefined &&
        sqlQuery('SELECT id FROM products WHERE sku COLLATE NOCASE = ? AND id != ?', [nextSku, id]).length
      ) {
        throw new Error('Another product already uses this SKU.')
      }
      const next: StockItem = {
        ...current,
        ...changes,
        id: current.id,
        stock: current.stock,
        name: changes.name !== undefined ? changes.name.trim() : current.name,
        sku: nextSku,
        lastUpdated: localDateISO(),
      }
      sqlExecute(
        'UPDATE products SET name=?, sku=?, brand=?, category=?, unit=?, purchase_rate=?, selling_rate=?, mrp=?, gst_pct=?, min_stock=?, max_stock=?, location=?, supplier=?, description=?, status=?, last_updated=? WHERE id=?',
        [
          next.name,
          next.sku,
          next.brand,
          next.category,
          next.unit,
          next.purchaseRate,
          next.sellingRate,
          next.mrp,
          next.gstPct,
          next.minStock,
          next.maxStock,
          next.location,
          next.supplier,
          next.description ?? null,
          next.status,
          next.lastUpdated,
          id,
        ]
      )
      return next
    })
  }

  adjustStock(id: EntityId, adjustment: StockAdjustment) {
    validateAdjustmentQuantity(adjustment)
    return withSqliteTransaction(() => {
      const product = this.getProduct(id)
      if (!product) throw new Error('Product was not found.')
      const calc = calculateStockAdjustment({ ...adjustment, currentStock: product.stock })
      if (calc.resultingStock < 0) {
        throw new Error(`Insufficient stock for ${product.name}. Available: ${product.stock} ${product.unit}.`)
      }
      sqlExecute('UPDATE products SET stock = ?, last_updated = ? WHERE id = ?', [
        calc.resultingStock,
        localDateISO(),
        id,
      ])
      const type = adjustment.type === 'remove' ? 'sale' : adjustment.type === 'add' ? 'purchase' : 'adjustment'
      this.record(id, calc.delta, type, adjustment.reference, adjustment.reason)
      return this.getProduct(id) as StockItem
    })
  }

  listStockMovements(productId?: EntityId) {
    const rows = productId
      ? sqlQuery<Record<string, unknown>>(
          'SELECT * FROM stock_movements WHERE product_id = ? ORDER BY occurred_at DESC, rowid DESC',
          [productId]
        )
      : sqlQuery<Record<string, unknown>>('SELECT * FROM stock_movements ORDER BY occurred_at DESC, rowid DESC')
    return rows.map(row => ({
      id: String(row.id),
      productId: String(row.product_id),
      quantity: Number(row.quantity),
      type: row.movement_type as StockMovementRecord['type'],
      reference: row.reference ? String(row.reference) : undefined,
      reason: row.reason ? String(row.reason) : undefined,
      date: String(row.occurred_at),
    }))
  }

  getLowStockProducts() {
    return this.listProducts().filter(product => product.stock < product.minStock)
  }

  private record(
    productId: string,
    quantity: number,
    type: StockMovementRecord['type'],
    reference?: string,
    reason?: string
  ) {
    sqlExecute(
      'INSERT INTO stock_movements (id, product_id, quantity, movement_type, reference, reason, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [`MOV-${crypto.randomUUID()}`, productId, quantity, type, reference ?? null, reason ?? null, new Date().toISOString()]
    )
  }

  private mapProduct(row: Record<string, unknown>): StockItem {
    return {
      id: String(row.id),
      name: String(row.name),
      sku: String(row.sku),
      brand: String(row.brand),
      category: row.category as StockItem['category'],
      unit: row.unit as StockItem['unit'],
      purchaseRate: Number(row.purchase_rate),
      sellingRate: Number(row.selling_rate),
      mrp: Number(row.mrp),
      gstPct: Number(row.gst_pct),
      stock: Number(row.stock),
      minStock: Number(row.min_stock),
      maxStock: Number(row.max_stock),
      location: String(row.location),
      supplier: String(row.supplier),
      description: row.description ? String(row.description) : undefined,
      status: row.status as StockItem['status'],
      lastUpdated: String(row.last_updated),
    }
  }
}

export const inventoryRepository: InventoryRepository = sqliteAvailable()
  ? new SQLiteInventoryRepository()
  : new InMemoryInventoryRepository()

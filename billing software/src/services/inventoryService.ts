import type { EntityId, StockAdjustment } from '../domain/types'
import type { StockItem } from '../types/inventory'
import { inventoryRepository, type CreateProductInput } from './inventoryRepository'
import { requirePermission } from './authService'

export const inventoryService = {
  async listProducts() {
    return inventoryRepository.listProducts()
  },
  async getProduct(id: EntityId) {
    return inventoryRepository.getProduct(id)
  },
  async searchProducts(query: string) {
    return inventoryRepository.searchProducts(query)
  },
  async createProduct(input: CreateProductInput) {
    requirePermission('inventory.createProduct')
    return inventoryRepository.createProduct(input)
  },
  async updateProduct(id: EntityId, changes: Partial<Omit<StockItem, 'id' | 'stock'>>) {
    requirePermission('inventory.editProduct')
    return inventoryRepository.updateProduct(id, changes)
  },
  async adjustStock(id: EntityId, adjustment: StockAdjustment) {
    requirePermission('inventory.adjustStock')
    return inventoryRepository.adjustStock(id, adjustment)
  },
  async getStockQuantity(id: EntityId) {
    return inventoryRepository.getStockQuantity(id)
  },
  async listStockMovements(productId?: EntityId) {
    return inventoryRepository.listStockMovements(productId)
  },
  async getLowStockProducts() {
    return inventoryRepository.getLowStockProducts()
  },
}

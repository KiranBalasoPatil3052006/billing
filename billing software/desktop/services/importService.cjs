const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const XLSX = require('xlsx')

const MAX_IMPORT_FILE_BYTES = 25 * 1024 * 1024 // 25 MB

const EXACT_HEADER_MAP = {
  'ITEM CODE': 'sku',
  'PRODUCT CODE': 'sku',
  'ITEM SKU': 'sku',
  'SKU': 'sku',
  'CODE': 'sku',
  'PRODUCT NAME': 'name',
  'ITEM NAME': 'name',
  'PRODUCT': 'name',
  'NAME': 'name',
  'DESCRIPTION': 'description',
  'DESC': 'description',
  'REMARKS': 'description',
  'DETAILS': 'description',
  'BRAND': 'brand',
  'MAKE': 'brand',
  'MANUFACTURER': 'brand',
  'CATEGORY': 'category',
  'GROUP': 'category',
  'TYPE': 'category',
  'UNIT': 'unit',
  'UOM': 'unit',
  'MEASURE': 'unit',
  'HSN': 'hsn',
  'HSN CODE': 'hsn',
  'HSN/SAC': 'hsn',
  'SUPPLIER': 'supplier',
  'SUPPLIER NAME': 'supplier',
  'VENDOR': 'supplier',
  'VENDOR NAME': 'supplier',
  'PURCHASE RATE': 'purchaseRate',
  'PURCHASE PRICE': 'purchaseRate',
  'BUY RATE': 'purchaseRate',
  'BUYING PRICE': 'purchaseRate',
  'COST': 'purchaseRate',
  'COST PRICE': 'purchaseRate',
  'SELLING RATE': 'sellingRate',
  'SELLING PRICE': 'sellingRate',
  'SALE RATE': 'sellingRate',
  'SALE PRICE': 'sellingRate',
  'UNIT PRICE': 'sellingRate',
  'PRICE': 'sellingRate',
  'RATE': 'sellingRate',
  'MRP': 'mrp',
  'MAX RETAIL PRICE': 'mrp',
  'GST': 'gstPct',
  'GST %': 'gstPct',
  'GST PCT': 'gstPct',
  'GST RATE': 'gstPct',
  'TAX': 'gstPct',
  'TAX %': 'gstPct',
  'MIN STOCK': 'minStock',
  'MIN_STOCK': 'minStock',
  'REORDER LEVEL': 'minStock',
  'MIN QUANTITY': 'minStock',
  'MIN QTY': 'minStock',
  'MAX STOCK': 'maxStock',
  'MAX_STOCK': 'maxStock',
  'MAX QUANTITY': 'maxStock',
  'MAX QTY': 'maxStock',
  'OPENING STOCK': 'openingStock',
  'INITIAL STOCK': 'openingStock',
  'OPENING QTY': 'openingStock',
  'OPENING_STOCK': 'openingStock',
  'STOCK': 'openingStock',
  'QTY': 'openingStock',
  'QUANTITY': 'openingStock',
  'LOCATION': 'location',
  'RACK LOCATION': 'location',
  'WAREHOUSE': 'location',
  'BIN': 'location',
}

function mapHeader(rawHeader) {
  const norm = String(rawHeader || '').trim().toUpperCase().replace(/\s+/g, ' ')
  if (!norm) return null
  if (EXACT_HEADER_MAP[norm]) return EXACT_HEADER_MAP[norm]

  // Ordered specifically to prevent misclassifying HSN CODE as sku, SUPPLIER NAME as name,
  // MAX RETAIL PRICE as sellingRate, UNIT PRICE as unit, MAX STOCK as openingStock, or COMBINED as bin.
  if (/\bHSN\b|\bSAC\b/.test(norm)) return 'hsn'
  if (/SUPPLIER|VENDOR/.test(norm)) return 'supplier'
  if (/DESCRIPTION|\bDESC\b|REMARKS/.test(norm)) return 'description'
  if (/\bMRP\b|MAX\.?\s*RETAIL/.test(norm)) return 'mrp'
  if (/MIN\s*STOCK|MIN_STOCK|REORDER|MIN\s*QTY|MIN\s*QUANTITY/.test(norm)) return 'minStock'
  if (/MAX\s*STOCK|MAX_STOCK|MAX\s*QTY|MAX\s*QUANTITY/.test(norm)) return 'maxStock'
  if (/PURCHASE\s*RATE|PURCHASE\s*PRICE|BUY\s*RATE|BUYING|\bCOST\b/.test(norm)) return 'purchaseRate'
  if (/UNIT\s*PRICE|SELLING\s*RATE|SELLING\s*PRICE|SALE\s*RATE|SALE\s*PRICE|\bPRICE\b|\bRATE\b/.test(norm)) return 'sellingRate'
  if (/ITEM\s*CODE|PRODUCT\s*CODE|ITEM\s*SKU|\bSKU\b|\bCODE\b/.test(norm)) return 'sku'
  if (/PRODUCT\s*NAME|ITEM\s*NAME|\bPRODUCT\b|\bNAME\b/.test(norm)) return 'name'
  if (/BRAND|MAKE|MANUFACTURER/.test(norm)) return 'brand'
  if (/CATEGORY|GROUP|\bTYPE\b/.test(norm)) return 'category'
  if (/\bUNIT\b|\bUOM\b|MEASURE/.test(norm)) return 'unit'
  if (/GST\s*%|\bGST\b|GST\s*PCT|TAX\s*%|\bTAX\b/.test(norm)) return 'gstPct'
  if (
    /OPENING\s*STOCK|INITIAL\s*STOCK|OPENING\s*QTY|OPENING_STOCK|^STOCK$|^QTY$|^QUANTITY$/.test(norm) ||
    (norm.includes('STOCK') && !norm.includes('MIN') && !norm.includes('MAX'))
  ) {
    return 'openingStock'
  }
  if (/LOCATION|RACK|WAREHOUSE|\bBIN\b/.test(norm)) return 'location'
  return null
}

function parseNum(val, def = 0) {
  if (val === null || val === undefined) return def
  if (typeof val === 'number') return Number.isFinite(val) ? val : def
  const cleaned = String(val)
    .replace(/₹|\brs\.?|\binr\b|,/gi, '')
    .trim()
  if (!cleaned) return def
  const match = cleaned.match(/-?\d+(?:\.\d+)?/)
  if (!match) return def
  const num = Number.parseFloat(match[0])
  return Number.isFinite(num) ? num : def
}

function generateUniqueSku(usedSkus) {
  let candidate
  do {
    candidate = `MT-AUTO-${crypto.randomInt(100000, 999999)}`
  } while (usedSkus.has(candidate.toUpperCase()))
  usedSkus.add(candidate.toUpperCase())
  return candidate
}

async function selectImportFile({ dialog, win }) {
  const result = await dialog.showOpenDialog(win || undefined, {
    title: 'Select Product Inventory File',
    filters: [{ name: 'Excel / CSV Files', extensions: ['xlsx', 'xls', 'csv'] }],
    properties: ['openFile'],
  })
  if (result.canceled || !result.filePaths.length) return { canceled: true }
  return { canceled: false, filePath: result.filePaths[0] }
}

function parseProductExcel({ db, filePath, log }) {
  if (!filePath || typeof filePath !== 'string' || !fs.existsSync(filePath)) {
    throw new Error('File not found.')
  }
  const stat = fs.statSync(filePath)
  if (!stat.isFile()) throw new Error('Selected path is not a file.')
  if (stat.size === 0) throw new Error('Selected file is empty.')
  if (stat.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error('Selected file exceeds the 25 MB safety limit.')
  }
  const ext = path.extname(filePath).toLowerCase()
  if (!['.xlsx', '.xls', '.csv'].includes(ext)) throw new Error('Unsupported file format.')

  const workbook = XLSX.readFile(filePath, { cellDates: false, dense: false })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) throw new Error('Workbook contains no sheets.')
  const sheet = workbook.Sheets[sheetName]
  const json = XLSX.utils.sheet_to_json(sheet, { header: 1 })
  if (json.length === 0) throw new Error('Selected file is empty.')

  const rawHeaders = json[0] || []
  const rawRows = json.slice(1)

  const existingSkuRows = db ? db.prepare('SELECT sku FROM products').all() : []
  const dbSkus = new Set(existingSkuRows.map(r => String(r.sku).trim().toUpperCase()))
  const reservedSkus = new Set(dbSkus)

  const parsedRows = []
  const duplicateSkusInFile = new Set()
  const seenSkusInFile = new Set()
  const skippedDetails = []

  let validCount = 0
  let duplicateCount = 0
  let warningCount = 0

  rawRows.forEach((row, idx) => {
    const rowNumber = idx + 2
    if (!row || row.length === 0 || row.every(cell => cell === null || cell === undefined || String(cell).trim() === '')) {
      return
    }

    const rowData = {}
    rawHeaders.forEach((h, colIdx) => {
      const mapped = mapHeader(h)
      const key = mapped || String(h).trim()
      if (mapped && !(mapped in rowData)) {
        rowData[mapped] = row[colIdx]
      } else if (!mapped) {
        rowData[key] = row[colIdx]
      }
    })

    const rawName = String(rowData.name ?? '').trim()
    const rawSku = String(rowData.sku ?? '').trim()

    if (!rawName) {
      warningCount++
      skippedDetails.push({ rowNumber, reason: 'Missing Product Name' })
      return
    }

    const rawPurchaseRate = parseNum(rowData.purchaseRate, 0)
    const rawSellingRate = parseNum(rowData.sellingRate, 0)
    const rawMrp = rowData.mrp !== undefined && rowData.mrp !== null && String(rowData.mrp).trim() !== ''
      ? parseNum(rowData.mrp, rawSellingRate)
      : rawSellingRate
    const rawGstPct = rowData.gstPct !== undefined && rowData.gstPct !== null && String(rowData.gstPct).trim() !== ''
      ? parseNum(rowData.gstPct, 18)
      : 18
    const rawOpeningStock = parseNum(rowData.openingStock, 0)
    const rawMinStock = rowData.minStock !== undefined && rowData.minStock !== null && String(rowData.minStock).trim() !== ''
      ? parseNum(rowData.minStock, 5)
      : 5
    const rawMaxStock = rowData.maxStock !== undefined && rowData.maxStock !== null && String(rowData.maxStock).trim() !== ''
      ? parseNum(rowData.maxStock, 0)
      : 0

    const normSku = rawSku.toUpperCase()

    if (rawSku && seenSkusInFile.has(normSku)) {
      duplicateSkusInFile.add(rawSku)
      duplicateCount++
      skippedDetails.push({ rowNumber, reason: `Duplicate SKU "${rawSku}" within file` })
      return
    }

    if (rawSku && dbSkus.has(normSku)) {
      duplicateCount++
      skippedDetails.push({ rowNumber, reason: `SKU "${rawSku}" already exists in database` })
      return
    }

    const warnings = []
    if (rawPurchaseRate < 0 || rawSellingRate < 0 || rawOpeningStock < 0 || rawMinStock < 0 || rawGstPct < 0) {
      warnings.push('Negative values clamped to 0')
    }
    if (rawGstPct > 100) {
      warnings.push('GST % clamped to 100')
    }

    const purchaseRate = Math.max(0, rawPurchaseRate)
    const sellingRate = Math.max(0, rawSellingRate)
    const mrp = Math.max(0, sellingRate, rawMrp)
    const gstPct = Math.min(100, Math.max(0, rawGstPct))
    const openingStock = Math.max(0, rawOpeningStock)
    const minStock = Math.max(0, rawMinStock)
    const maxStock = rawMaxStock > 0 ? Math.max(rawMaxStock, openingStock, minStock) : 0

    const finalSku = rawSku || generateUniqueSku(reservedSkus)
    if (rawSku) {
      seenSkusInFile.add(normSku)
      reservedSkus.add(normSku)
    }

    if (warnings.length > 0) warningCount++
    validCount++

    parsedRows.push({
      rowNumber,
      sku: finalSku,
      name: rawName,
      brand: String(rowData.brand ?? '').trim() || 'Generic',
      category: (String(rowData.category ?? '').trim() || 'other').toLowerCase().replace(/\s+/g, '_'),
      unit: (String(rowData.unit ?? '').trim() || 'pcs').toLowerCase(),
      purchaseRate,
      sellingRate,
      mrp,
      gstPct,
      openingStock,
      minStock,
      maxStock,
      location: String(rowData.location ?? '').trim() || 'Main Store',
      supplier: String(rowData.supplier ?? '').trim() || 'Murali Traders',
      description: String(rowData.description ?? '').trim() || null,
      warningNote: warnings.join('; '),
    })
  })

  if (typeof log === 'function') {
    log(
      `import:parse-excel completed file=${filePath} totalRows=${rawRows.length} valid=${validCount} duplicates=${duplicateCount} warnings=${warningCount}`
    )
  }
  return {
    filePath,
    sheetName,
    sheets: workbook.SheetNames,
    totalRows: rawRows.length,
    validCount,
    duplicateCount,
    warningCount,
    rows: parsedRows,
    duplicateSkus: Array.from(duplicateSkusInFile),
    skippedDetails,
  }
}

function validateProductInput(p, idx, seenSkus) {
  if (!p || typeof p !== 'object') {
    throw new Error(`Row ${idx + 1}: invalid product entry.`)
  }
  const name = String(p.name ?? '').trim()
  if (!name) {
    throw new Error(`Row ${idx + 1}: product name is required.`)
  }
  const purchaseRate = Number(p.purchaseRate ?? 0)
  const sellingRate = Number(p.sellingRate ?? 0)
  const mrpRaw = p.mrp !== undefined && p.mrp !== null ? Number(p.mrp) : sellingRate
  const gstPct = p.gstPct !== undefined && p.gstPct !== null ? Number(p.gstPct) : 18
  const openingStock = Number(p.openingStock ?? 0)
  const minStock = p.minStock !== undefined && p.minStock !== null ? Number(p.minStock) : 5
  const maxStockRaw = p.maxStock !== undefined && p.maxStock !== null ? Number(p.maxStock) : 0

  if (
    !Number.isFinite(purchaseRate) || purchaseRate < 0 ||
    !Number.isFinite(sellingRate) || sellingRate < 0 ||
    !Number.isFinite(mrpRaw) || mrpRaw < 0 ||
    !Number.isFinite(gstPct) || gstPct < 0 || gstPct > 100 ||
    !Number.isFinite(openingStock) || openingStock < 0 ||
    !Number.isFinite(minStock) || minStock < 0 ||
    !Number.isFinite(maxStockRaw) || maxStockRaw < 0
  ) {
    throw new Error(`Row ${idx + 1} ("${name}"): numeric values must be finite and non-negative (GST 0-100).`)
  }

  let sku = String(p.sku ?? '').trim()
  if (!sku) {
    sku = generateUniqueSku(seenSkus)
  } else {
    const normSku = sku.toUpperCase()
    if (seenSkus.has(normSku)) {
      throw new Error(`Row ${idx + 1} ("${name}"): duplicate SKU "${sku}".`)
    }
    seenSkus.add(normSku)
  }

  const mrp = Math.max(0, sellingRate, mrpRaw)
  const maxStock = maxStockRaw > 0 ? Math.max(maxStockRaw, openingStock, minStock) : Math.max(openingStock * 3, minStock * 5, 100)

  return {
    id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : crypto.randomUUID(),
    name,
    sku,
    brand: String(p.brand ?? '').trim() || 'Generic',
    category: (String(p.category ?? '').trim() || 'other').toLowerCase().replace(/\s+/g, '_'),
    unit: (String(p.unit ?? '').trim() || 'pcs').toLowerCase(),
    purchaseRate,
    sellingRate,
    mrp,
    gstPct,
    openingStock,
    minStock,
    maxStock,
    location: String(p.location ?? '').trim() || 'Main Store',
    supplier: String(p.supplier ?? '').trim() || 'Murali Traders',
    description: String(p.description ?? '').trim() || null,
  }
}

async function executeProductImport({ app, db, payload, log }) {
  if (!db) throw new Error('Local database is not open.')
  const { products = [] } = payload || {}
  if (!Array.isArray(products) || products.length === 0) {
    throw new Error('No valid products to import.')
  }

  const existingSkuRows = db.prepare('SELECT sku FROM products').all()
  const usedSkus = new Set(existingSkuRows.map(r => String(r.sku).trim().toUpperCase()))
  const validatedProducts = products.map((p, idx) => validateProductInput(p, idx, usedSkus))

  const dataDir = path.join(app.getPath('userData'), 'data')
  fs.mkdirSync(dataDir, { recursive: true })
  const safetyBackupPath = path.join(dataDir, `patora-safety-backup-pre-import-${Date.now()}.sqlite`)
  if (typeof log === 'function') log(`creating pre-import safety backup path=${safetyBackupPath}`)
  await db.backup(safetyBackupPath)

  const now = new Date().toISOString()
  const adminUser = db.prepare("SELECT id FROM users WHERE lower(role) = 'admin' ORDER BY rowid LIMIT 1").get()
  const actorId = adminUser ? adminUser.id : null

  const insertProduct = db.prepare(`
    INSERT INTO products (id, name, sku, brand, category, unit, purchase_rate, selling_rate, mrp, gst_pct, stock, min_stock, max_stock, location, supplier, description, status, last_updated)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
  `)

  const insertMovement = db.prepare(`
    INSERT INTO stock_movements (id, product_id, quantity, movement_type, reference, reason, occurred_at)
    VALUES (?, ?, ?, 'purchase', 'OPENING_STOCK', 'Initial Stock Import', ?)
  `)

  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (id, event, actor_id, entity_id, metadata_json, occurred_at)
    VALUES (?, 'product.import', ?, ?, ?, ?)
  `)

  let importedCount = 0

  db.transaction(() => {
    for (const p of validatedProducts) {
      insertProduct.run(
        p.id,
        p.name,
        p.sku,
        p.brand,
        p.category,
        p.unit,
        p.purchaseRate,
        p.sellingRate,
        p.mrp,
        p.gstPct,
        p.openingStock,
        p.minStock,
        p.maxStock,
        p.location,
        p.supplier,
        p.description,
        now
      )

      if (p.openingStock > 0) {
        insertMovement.run(crypto.randomUUID(), p.id, p.openingStock, now)
      }

      insertAudit.run(
        crypto.randomUUID(),
        actorId,
        p.id,
        JSON.stringify({ name: p.name, sku: p.sku, openingStock: p.openingStock }),
        now
      )

      importedCount++
    }
  })()

  if (typeof log === 'function') {
    log(`import:execute-products completed importedCount=${importedCount} safetyBackup=${safetyBackupPath}`)
  }
  return { success: true, importedCount, safetyBackupPath }
}

module.exports = {
  mapHeader,
  parseNum,
  selectImportFile,
  parseProductExcel,
  executeProductImport,
}

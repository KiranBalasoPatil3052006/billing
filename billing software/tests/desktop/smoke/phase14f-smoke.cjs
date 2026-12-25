const path = require('node:path')
const assert = require('node:assert/strict')

module.exports = async function smoke({ win, db, app }) {
  const excelFile = process.env.MURALI_TEST_EXCEL || path.resolve(__dirname, '../../../assets/Murali_Traders_Product_List.xlsx')

  // Test 1: Parse Excel File via IPC
  const preview = await win.webContents.executeJavaScript(`
    window.patoraDesktop.import.parseExcel(${JSON.stringify(excelFile)})
  `)

  assert.equal(preview.sheetName, 'Product Inventory')
  assert.equal(preview.totalRows, 20)
  assert.equal(preview.validCount, 20)
  assert.equal(preview.duplicateCount, 0)
  assert.equal(preview.rows.length, 20)

  // Test 2: Verify Column Mapping
  const row1 = preview.rows[0]
  assert.equal(row1.sku, 'MT-PIP-001')
  assert.equal(row1.name, 'GI Pipe 1 inch Class B')
  assert.equal(row1.brand, 'Tata Steel')
  assert.equal(row1.category, 'gi_pipes')
  assert.equal(row1.unit, 'length')
  assert.equal(row1.purchaseRate, 1200)
  assert.equal(row1.sellingRate, 1450)
  assert.equal(row1.mrp, 1500)
  assert.equal(row1.openingStock, 50)
  assert.equal(row1.minStock, 10)
  assert.equal(row1.location, 'Warehouse A1')

  // Test 3: Execute Import into Database via IPC
  const importRes = await win.webContents.executeJavaScript(`
    window.patoraDesktop.import.executeProducts({ products: ${JSON.stringify(preview.rows)} })
  `)

  assert.equal(importRes.success, true)
  assert.equal(importRes.importedCount, 20)
  assert(importRes.safetyBackupPath && importRes.safetyBackupPath.includes('pre-import'), 'Pre-import safety backup path missing!')

  // Test 4: Verify Duplicate SKU Rejection on re-parse
  const reParse = await win.webContents.executeJavaScript(`
    window.patoraDesktop.import.parseExcel(${JSON.stringify(excelFile)})
  `)
  assert.equal(reParse.validCount, 0, 'Re-parsing imported SKUs should find 0 valid rows!')
  assert.equal(reParse.duplicateCount, 20, 'Re-parsing imported SKUs should flag 20 duplicate SKUs against DB!')

  return {
    previewSummary: { totalRows: preview.totalRows, validCount: preview.validCount },
    importResult: importRes,
    duplicateRejection: { duplicateCount: reParse.duplicateCount },
  }
}

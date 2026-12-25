import path from 'node:path'
import XLSX from 'xlsx'

const filePath = path.resolve('assets/Murali_Traders_Product_List.xlsx')
const workbook = XLSX.readFile(filePath)
const sheetName = workbook.SheetNames[0]
const sheet = workbook.Sheets[sheetName]

const json = XLSX.utils.sheet_to_json(sheet, { header: 1 })
const headers = json[0] || []
const dataRows = json.slice(1)

console.log('=== CLIENT EXCEL FILE AUDIT ===')
console.log('Workbook Path:', filePath)
console.log('Sheets:', workbook.SheetNames)
console.log('Target Sheet:', sheetName)
console.log('Total Rows (incl header):', json.length)
console.log('Total Data Rows:', dataRows.length)
console.log('Header Columns:', headers)

const first10 = dataRows.slice(0, 10).map((row, idx) => {
  const item = {}
  headers.forEach((h, i) => { item[h] = row[i] })
  return { rowNumber: idx + 2, ...item }
})

console.log('\n--- First 10 Rows ---')
console.dir(first10, { depth: null })

let blankRows = 0
let missingName = 0
let duplicateSkus = new Set()
let seenSkus = new Set()
let numericIssues = 0

dataRows.forEach((row, idx) => {
  if (!row || row.length === 0 || row.every(cell => cell === null || cell === undefined || String(cell).trim() === '')) {
    blankRows++
    return
  }
  const item = {}
  headers.forEach((h, i) => { item[h] = row[i] })
  const sku = String(item['ITEM CODE'] || '').trim()
  const name = String(item['PRODUCT NAME'] || '').trim()

  if (!name) missingName++
  if (sku) {
    if (seenSkus.has(sku)) duplicateSkus.add(sku)
    else seenSkus.add(sku)
  }

  const purchaseRate = parseFloat(String(item['PURCHASE RATE'] || '0').replace(/[^0-9.-]+/g, ''))
  const sellingRate = parseFloat(String(item['SELLING RATE'] || '0').replace(/[^0-9.-]+/g, ''))
  if (isNaN(purchaseRate) || isNaN(sellingRate)) numericIssues++
})

console.log('\n--- Audit Summary ---')
console.log('Blank Rows:', blankRows)
console.log('Missing Product Name:', missingName)
console.log('Duplicate SKUs in File:', Array.from(duplicateSkus))
console.log('Numeric Parsing Issues:', numericIssues)

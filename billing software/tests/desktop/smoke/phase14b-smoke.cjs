const path = require('node:path')
const fs = require('node:fs')

module.exports = async function smoke({ win, db, app }) {
  const testDir = path.join(app.getPath('userData'), 'test-exports')
  fs.mkdirSync(testDir, { recursive: true })

  const csvPath = path.join(testDir, 'test-export.csv')
  const excelPath = path.join(testDir, 'test-export.xlsx')
  const pdfPath = path.join(testDir, 'test-export.pdf')

  const csvRes = await win.webContents.executeJavaScript(`
    window.patoraDesktop.export.csv({
      customPath: ${JSON.stringify(csvPath)},
      defaultFilename: 'test-export.csv',
      headers: ['ID', 'Name', 'Category', 'Price'],
      rows: [
        ['C1', 'Widget A', 'FMCG', 150.50],
        ['C2', 'Gadget "B", Special', 'Electronics', 999.00]
      ]
    })
  `)

  const excelRes = await win.webContents.executeJavaScript(`
    window.patoraDesktop.export.excel({
      customPath: ${JSON.stringify(excelPath)},
      defaultFilename: 'test-export.xlsx',
      sheetName: 'Products',
      headers: ['ID', 'Name', 'Category', 'Price'],
      rows: [
        ['C1', 'Widget A', 'FMCG', 150.50],
        ['C2', 'Gadget B', 'Electronics', 999.00]
      ]
    })
  `)

  const pdfRes = await win.webContents.executeJavaScript(`
    window.patoraDesktop.export.pdf({
      customPath: ${JSON.stringify(pdfPath)},
      defaultFilename: 'test-export.pdf',
      title: 'Patora Test Export Report',
      headers: ['ID', 'Name', 'Category', 'Price'],
      rows: [
        ['C1', 'Widget A', 'FMCG', '₹150.50'],
        ['C2', 'Gadget B', 'Electronics', '₹999.00']
      ]
    })
  `)

  const systemInfo = await win.webContents.executeJavaScript(`
    window.patoraDesktop.system.getInfo()
  `)

  return {
    csv: { ...csvRes, path: csvPath },
    excel: { ...excelRes, path: excelPath },
    pdf: { ...pdfRes, path: pdfPath },
    systemInfo,
  }
}

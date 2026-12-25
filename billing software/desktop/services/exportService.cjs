const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')

// Strip XML 1.0 illegal control characters while preserving tab, LF, CR
function stripInvalidXmlChars(str) {
  return String(str ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
}

function escapeXml(str) {
  return stripInvalidXmlChars(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function sanitizeSheetName(name) {
  const cleaned = stripInvalidXmlChars(name || 'Sheet1')
    .replace(/[:\\/?*\[\]]/g, ' ')
    .trim()
    .slice(0, 31)
  return cleaned || 'Sheet1'
}

// Neutralize CSV formula injection (Excel / LibreOffice Calc) while preserving plain negative numbers
function sanitizeCsvCell(val) {
  if (val === null || val === undefined) return ''
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : ''
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE'
  const str = String(val)
  if (/^[=+\-@\t\r]/.test(str) && !/^-\d+(?:\.\d+)?$/.test(str.trim())) {
    return `'${str}`
  }
  return str
}

function formatCsv(headers, rows) {
  const escapeCell = val => {
    const str = sanitizeCsvCell(val)
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`
    }
    return str
  }
  const headerLine = headers.map(escapeCell).join(',')
  const rowLines = rows.map(row => row.map(escapeCell).join(','))
  return '\uFEFF' + [headerLine, ...rowLines].join('\r\n')
}

function writeFileAtomic(destPath, content, encoding) {
  const tmpPath = path.join(path.dirname(destPath), `.tmp-export-${crypto.randomUUID()}`)
  try {
    if (encoding) {
      fs.writeFileSync(tmpPath, content, encoding)
    } else {
      fs.writeFileSync(tmpPath, content)
    }
    fs.renameSync(tmpPath, destPath)
  } catch (error) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath)
    } catch {}
    throw error
  }
}

function crc32(buf) {
  let c = -1
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0)
    }
  }
  return (c ^ -1) >>> 0
}

function colName(n) {
  let s = ''
  while (n >= 0) {
    s = String.fromCharCode((n % 26) + 65) + s
    n = Math.floor(n / 26) - 1
  }
  return s
}

function createZipBuffer(entries) {
  const localHeaders = []
  const centralDirs = []
  let offset = 0

  for (const entry of entries) {
    const fileNameBuf = Buffer.from(entry.name, 'utf8')
    const fileData = entry.data
    const dataCrc = crc32(fileData)
    const dataLen = fileData.length

    const lh = Buffer.alloc(30 + fileNameBuf.length)
    lh.writeUInt32LE(0x04034b50, 0)
    lh.writeUInt16LE(20, 4)
    lh.writeUInt16LE(0x0800, 6) // UTF-8 filename flag
    lh.writeUInt16LE(0, 8)
    lh.writeUInt16LE(0, 10)
    lh.writeUInt16LE(0, 12)
    lh.writeUInt32LE(dataCrc, 14)
    lh.writeUInt32LE(dataLen, 18)
    lh.writeUInt32LE(dataLen, 22)
    lh.writeUInt16LE(fileNameBuf.length, 26)
    lh.writeUInt16LE(0, 28)
    fileNameBuf.copy(lh, 30)

    localHeaders.push(Buffer.concat([lh, fileData]))

    const cd = Buffer.alloc(46 + fileNameBuf.length)
    cd.writeUInt32LE(0x02014b50, 0)
    cd.writeUInt16LE(20, 4)
    cd.writeUInt16LE(20, 6)
    cd.writeUInt16LE(0x0800, 8) // UTF-8 filename flag
    cd.writeUInt16LE(0, 10)
    cd.writeUInt16LE(0, 12)
    cd.writeUInt16LE(0, 14)
    cd.writeUInt32LE(dataCrc, 16)
    cd.writeUInt32LE(dataLen, 20)
    cd.writeUInt32LE(dataLen, 24)
    cd.writeUInt16LE(fileNameBuf.length, 28)
    cd.writeUInt16LE(0, 30)
    cd.writeUInt16LE(0, 32)
    cd.writeUInt16LE(0, 34)
    cd.writeUInt16LE(0, 36)
    cd.writeUInt32LE(0, 38)
    cd.writeUInt32LE(offset, 42)
    fileNameBuf.copy(cd, 46)

    centralDirs.push(cd)
    offset += lh.length + dataLen
  }

  const centralDirBuffer = Buffer.concat(centralDirs)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralDirBuffer.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...localHeaders, centralDirBuffer, eocd])
}

function generateXlsxBuffer(headers, rows, sheetName = 'Sheet1') {
  const safeSheetName = sanitizeSheetName(sheetName)
  let sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>`
  sheetXml += `<row r="1">`
  headers.forEach((h, colIdx) => {
    sheetXml += `<c r="${colName(colIdx)}1" t="inlineStr"><is><t xml:space="preserve">${escapeXml(h)}</t></is></c>`
  })
  sheetXml += `</row>`

  rows.forEach((row, rowIdx) => {
    const rNum = rowIdx + 2
    sheetXml += `<row r="${rNum}">`
    row.forEach((val, colIdx) => {
      const cRef = `${colName(colIdx)}${rNum}`
      if (val === null || val === undefined) return
      if (typeof val === 'number') {
        if (Number.isFinite(val)) {
          sheetXml += `<c r="${cRef}" t="n"><v>${val}</v></c>`
        }
      } else if (typeof val === 'boolean') {
        sheetXml += `<c r="${cRef}" t="b"><v>${val ? 1 : 0}</v></c>`
      } else {
        sheetXml += `<c r="${cRef}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(val)}</t></is></c>`
      }
    })
    sheetXml += `</row>`
  })
  sheetXml += `</sheetData></worksheet>`

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXml(safeSheetName)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>
  <fills count="1"><fill><patternFill fillType="none"/></fill></fills>
  <borders count="1"><border/></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>
</styleSheet>`

  return createZipBuffer([
    { name: '[Content_Types].xml', data: Buffer.from(contentTypesXml, 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(relsXml, 'utf8') },
    { name: 'xl/_rels/workbook.xml.rels', data: Buffer.from(workbookRelsXml, 'utf8') },
    { name: 'xl/workbook.xml', data: Buffer.from(workbookXml, 'utf8') },
    { name: 'xl/styles.xml', data: Buffer.from(stylesXml, 'utf8') },
    { name: 'xl/worksheets/sheet1.xml', data: Buffer.from(sheetXml, 'utf8') },
  ])
}

async function resolveExportDestination({ dialog, win, customPath, title, defaultPath, filters }) {
  let destPath = customPath
  if (destPath !== undefined && destPath !== null) {
    if (typeof destPath !== 'string' || !path.isAbsolute(destPath)) {
      throw new Error('Export destination path must be absolute.')
    }
  } else {
    const saveResult = await dialog.showSaveDialog(win || undefined, { title, defaultPath, filters })
    if (saveResult.canceled || !saveResult.filePath) return null
    destPath = saveResult.filePath
  }
  const resolved = path.resolve(destPath)
  fs.mkdirSync(path.dirname(resolved), { recursive: true })
  return resolved
}

async function exportCsv({ dialog, win, payload, log }) {
  const { defaultFilename = 'export.csv', headers = [], rows = [], customPath } = payload || {}
  const destPath = await resolveExportDestination({
    dialog,
    win,
    customPath,
    title: 'Save CSV File',
    defaultPath: defaultFilename,
    filters: [{ name: 'CSV Files', extensions: ['csv'] }],
  })
  if (!destPath) return { canceled: true }

  writeFileAtomic(destPath, formatCsv(headers, rows), 'utf8')
  const stat = fs.statSync(destPath)
  if (!stat || stat.size === 0) throw new Error('CSV file creation failed or produced an empty file.')

  if (typeof log === 'function') log(`export:csv completed path=${destPath} sizeBytes=${stat.size}`)
  return { canceled: false, path: destPath, sizeBytes: stat.size }
}

async function exportExcel({ dialog, win, payload, log }) {
  const { defaultFilename = 'export.xlsx', sheetName = 'Sheet1', headers = [], rows = [], customPath } = payload || {}
  const destPath = await resolveExportDestination({
    dialog,
    win,
    customPath,
    title: 'Save Excel Spreadsheet',
    defaultPath: defaultFilename,
    filters: [{ name: 'Excel Spreadsheets', extensions: ['xlsx'] }],
  })
  if (!destPath) return { canceled: true }

  writeFileAtomic(destPath, generateXlsxBuffer(headers, rows, sheetName))
  const stat = fs.statSync(destPath)
  if (!stat || stat.size === 0) throw new Error('Excel file creation failed or produced an empty file.')

  if (typeof log === 'function') log(`export:excel completed path=${destPath} sizeBytes=${stat.size}`)
  return { canceled: false, path: destPath, sizeBytes: stat.size }
}

async function exportPdf({ BrowserWindow, dialog, win, payload, log }) {
  const { defaultFilename = 'report.pdf', title = 'Murali Traders Report', headers = [], rows = [], customPath } = payload || {}
  const destPath = await resolveExportDestination({
    dialog,
    win,
    customPath,
    title: 'Save PDF Report',
    defaultPath: defaultFilename,
    filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
  })
  if (!destPath) return { canceled: true }

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 24px; color: #111827; }
    h1 { color: #0F4C81; font-size: 20px; margin-bottom: 6px; }
    p { font-size: 11px; color: #6B7280; margin-top: 0; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #E5E7EB; padding: 8px 12px; text-align: left; font-size: 12px; }
    th { background: #0F4C81; color: #ffffff; font-weight: 600; }
    tr:nth-child(even) { background: #F9FAFB; }
  </style>
</head>
<body>
  <h1>${escapeXml(title)}</h1>
  <p>Murali Traders — Pipes &amp; Tubes Trading — Report Generated on ${escapeXml(new Date().toLocaleString())}</p>
  <table>
    <thead><tr>${headers.map(h => `<th>${escapeXml(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${escapeXml(c)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table>
</body>
</html>`

  const tempHtmlPath = path.join(os.tmpdir(), `murali-pdf-${crypto.randomUUID()}.html`)
  let pdfWin = null
  try {
    fs.writeFileSync(tempHtmlPath, html, 'utf8')
    pdfWin = new BrowserWindow({
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        javascript: false,
      },
    })
    pdfWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    pdfWin.webContents.on('will-navigate', event => event.preventDefault())
    await pdfWin.loadFile(tempHtmlPath)
    const pdfData = await pdfWin.webContents.printToPDF({ printBackground: true, landscape: headers.length > 5 })
    writeFileAtomic(destPath, pdfData)
  } finally {
    if (pdfWin && !pdfWin.isDestroyed()) {
      try {
        pdfWin.destroy()
      } catch {}
    }
    try {
      if (fs.existsSync(tempHtmlPath)) fs.unlinkSync(tempHtmlPath)
    } catch {}
  }

  const stat = fs.statSync(destPath)
  if (!stat || stat.size === 0) throw new Error('PDF file creation failed or produced an empty file.')

  if (typeof log === 'function') log(`export:pdf completed path=${destPath} sizeBytes=${stat.size}`)
  return { canceled: false, path: destPath, sizeBytes: stat.size }
}

module.exports = {
  stripInvalidXmlChars,
  sanitizeSheetName,
  sanitizeCsvCell,
  formatCsv,
  generateXlsxBuffer,
  exportCsv,
  exportExcel,
  exportPdf,
}

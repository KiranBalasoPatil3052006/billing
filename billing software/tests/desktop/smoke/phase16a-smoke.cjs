module.exports = async function smoke({ win }) {
  const exportPath = process.env.PATORA_EXPORT_FILE
  const importPath = process.env.PATORA_IMPORT_FILE || exportPath
  const mode = process.env.PATORA_PORTABILITY_MODE || 'export'

  if (mode === 'export') {
    const res = await win.webContents.executeJavaScript(`
      window.patoraDesktop.businessData.export(${JSON.stringify(exportPath)})
    `)
    return res
  }

  if (mode === 'select-import') {
    const res = await win.webContents.executeJavaScript(`
      window.patoraDesktop.businessData.selectImport(${JSON.stringify(importPath)})
    `)
    return res
  }

  if (mode === 'execute-import') {
    const res = await win.webContents.executeJavaScript(`
      window.patoraDesktop.businessData.executeImport(${JSON.stringify(importPath)})
    `)
    return res
  }

  const exportRes = await win.webContents.executeJavaScript(`
    window.patoraDesktop.businessData.export(${JSON.stringify(exportPath)})
  `)
  const selectRes = await win.webContents.executeJavaScript(`
    window.patoraDesktop.businessData.selectImport(${JSON.stringify(exportRes.path)})
  `)
  const executeRes = await win.webContents.executeJavaScript(`
    window.patoraDesktop.businessData.executeImport(${JSON.stringify(exportRes.path)})
  `)

  return { exportRes, selectRes, executeRes }
}

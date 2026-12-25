module.exports = async function smoke({ win, app }) {
  const destPath = process.env.PATORA_BACKUP_FILE
  const res = await win.webContents.executeJavaScript(`
    window.patoraDesktop.sqlite.backup(${JSON.stringify(destPath)})
  `)
  return res
}

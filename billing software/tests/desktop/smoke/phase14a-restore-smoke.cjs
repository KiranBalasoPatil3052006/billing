module.exports = async function smoke({ win, app }) {
  const restorePath = process.env.PATORA_RESTORE_FILE
  const res = await win.webContents.executeJavaScript(`
    window.patoraDesktop.sqlite.restore(${JSON.stringify(restorePath)})
  `)
  return res
}

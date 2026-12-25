module.exports = async function smoke({ win }) {
  const statusRes = await win.webContents.executeJavaScript(`
    window.patoraDesktop.licensing.getStatus()
  `)
  return statusRes
}

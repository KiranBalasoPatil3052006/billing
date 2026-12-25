module.exports = async function smoke({ win }) {
  const statusRes = await win.webContents.executeJavaScript(`
    window.patoraDesktop.licensing.getStatus()
  `)
  const activateRes = await win.webContents.executeJavaScript(`
    window.patoraDesktop.licensing.activate('MT-INVALID-KEY-FORMAT')
  `)
  const refreshRes = await win.webContents.executeJavaScript(`
    window.patoraDesktop.licensing.refresh()
  `)
  return { statusRes, activateRes, refreshRes }
}

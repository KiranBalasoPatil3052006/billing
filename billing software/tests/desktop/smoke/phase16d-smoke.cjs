module.exports = async function smoke({ win }) {
  const statusRes = await win.webContents.executeJavaScript(`
    window.patoraDesktop.licensing.getStatus()
  `)
  const policyRes = await win.webContents.executeJavaScript(`
    window.patoraDesktop.licensing.getAccessPolicy()
  `)
  return { statusRes, policyRes }
}

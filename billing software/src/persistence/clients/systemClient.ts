import type { SystemInfo } from '../types'

export async function getSystemInfo(): Promise<SystemInfo | null> {
  const systemApi = window.patoraDesktop?.system
  if (systemApi?.getInfo) return systemApi.getInfo()
  return null
}

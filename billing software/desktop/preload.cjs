const { contextBridge, ipcRenderer } = require('electron')

function unwrapSyncResponse(res, fallbackMessage) {
  if (res && typeof res === 'object' && 'ok' in res) {
    if (!res.ok) {
      throw new Error(res.error || fallbackMessage)
    }
    return res.data
  }
  return res
}

const sqlite = {
  execute: command => ipcRenderer.invoke('sqlite:execute', command),
  query: command => ipcRenderer.invoke('sqlite:query', command),
  transaction: commands => ipcRenderer.invoke('sqlite:transaction', commands),
  backup: customPath => ipcRenderer.invoke('sqlite:backup', customPath),
  restore: customPath => ipcRenderer.invoke('sqlite:restore', customPath),
}
const exportApi = {
  csv: payload => ipcRenderer.invoke('export:csv', payload),
  excel: payload => ipcRenderer.invoke('export:excel', payload),
  pdf: payload => ipcRenderer.invoke('export:pdf', payload),
}
const systemApi = {
  getInfo: () => ipcRenderer.invoke('system:get-info'),
}
const importApi = {
  selectFile: () => ipcRenderer.invoke('import:select-file'),
  parseExcel: filePath => ipcRenderer.invoke('import:parse-excel', filePath),
  executeProducts: payload => ipcRenderer.invoke('import:execute-products', payload),
}
const businessDataApi = {
  export: customPath => ipcRenderer.invoke('business-data:export', customPath),
  selectImport: customPath => ipcRenderer.invoke('business-data:import-select', customPath),
  executeImport: filePath => ipcRenderer.invoke('business-data:import-execute', filePath),
}
const licensingApi = {
  getStatus: () => ipcRenderer.invoke('licensing:get-status'),
  activate: activationKey => ipcRenderer.invoke('licensing:activate', activationKey),
  refresh: () => ipcRenderer.invoke('licensing:refresh'),
  getAccessPolicy: () => ipcRenderer.invoke('licensing:get-access-policy'),
}
const monitoringApi = {
  getHeartbeatStatus: () => ipcRenderer.invoke('licensing:get-heartbeat-status'),
}
contextBridge.exposeInMainWorld('patoraDesktop', {
  sqlite,
  export: exportApi,
  system: systemApi,
  import: importApi,
  businessData: businessDataApi,
  licensing: licensingApi,
  monitoring: monitoringApi,
  sqliteSync: {
    query: command =>
      unwrapSyncResponse(
        ipcRenderer.sendSync('sqlite:sync-query', command),
        'The local database could not be read.'
      ),
    execute: command =>
      unwrapSyncResponse(
        ipcRenderer.sendSync('sqlite:sync-execute', command),
        'The local database could not save this change.'
      ),
    beginTransaction: () =>
      unwrapSyncResponse(
        ipcRenderer.sendSync('sqlite:sync-begin'),
        'The local database could not start this operation.'
      ),
    commitTransaction: () =>
      unwrapSyncResponse(
        ipcRenderer.sendSync('sqlite:sync-commit'),
        'The local database could not commit this operation.'
      ),
    rollbackTransaction: () =>
      unwrapSyncResponse(
        ipcRenderer.sendSync('sqlite:sync-rollback'),
        'The local database could not roll back this operation.'
      ),
  },
})

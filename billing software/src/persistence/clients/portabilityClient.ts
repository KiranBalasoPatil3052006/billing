import type {
  BusinessDataExportResult,
  BusinessDataImportPreview,
  BusinessDataImportResult,
} from '../types'

export async function exportBusinessData(customPath?: string): Promise<BusinessDataExportResult> {
  const api = window.patoraDesktop?.businessData
  if (api?.export) return api.export(customPath)
  return { canceled: true }
}

export async function selectBusinessDataImport(customPath?: string): Promise<BusinessDataImportPreview> {
  const api = window.patoraDesktop?.businessData
  if (api?.selectImport) return api.selectImport(customPath)
  return { canceled: true }
}

export async function executeBusinessDataImport(filePath: string): Promise<BusinessDataImportResult> {
  const api = window.patoraDesktop?.businessData
  if (api?.executeImport) return api.executeImport(filePath)
  throw new Error('Business data import is supported in the desktop application runtime.')
}

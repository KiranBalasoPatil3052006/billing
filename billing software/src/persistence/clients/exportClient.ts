import type { ExportPayload, ExportResult } from '../types'

export async function exportCsv(payload: ExportPayload): Promise<ExportResult> {
  const exportApi = window.patoraDesktop?.export
  if (exportApi?.csv) return exportApi.csv(payload)
  return { canceled: true }
}

export async function exportExcel(payload: ExportPayload): Promise<ExportResult> {
  const exportApi = window.patoraDesktop?.export
  if (exportApi?.excel) return exportApi.excel(payload)
  return { canceled: true }
}

export async function exportPdf(payload: ExportPayload): Promise<ExportResult> {
  const exportApi = window.patoraDesktop?.export
  if (exportApi?.pdf) return exportApi.pdf(payload)
  return { canceled: true }
}

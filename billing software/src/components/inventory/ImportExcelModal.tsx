import { useEffect, useState } from 'react'
import type { ImportPreviewData, ImportExecuteResult } from '../../persistence/database'

interface Props {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void | Promise<void>
  onNotify: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

export function ImportExcelModal({ isOpen, onClose, onSuccess, onNotify }: Props) {
  const [step, setStep] = useState<'select' | 'preview' | 'importing' | 'complete'>('select')
  const [loading, setLoading] = useState(false)
  const [previewData, setPreviewData] = useState<ImportPreviewData | null>(null)
  const [importResult, setImportResult] = useState<ImportExecuteResult | null>(null)

  const handleReset = () => {
    if (step === 'importing') return
    setStep('select')
    setPreviewData(null)
    setImportResult(null)
    onClose()
  }

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && step !== 'importing') handleReset()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, step])

  if (!isOpen) return null

  const handleSelectFile = async () => {
    const importApi = window.patoraDesktop?.import
    if (!importApi?.selectFile || !importApi?.parseExcel) {
      onNotify('Excel import is supported in the desktop application runtime.', 'warning')
      return
    }

    try {
      setLoading(true)
      const sel = await importApi.selectFile()
      if (sel.canceled || !sel.filePath) return
      const preview = await importApi.parseExcel(sel.filePath)
      setPreviewData(preview)
      setStep('preview')
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to parse selected file.', 'error')
    } finally {
      setLoading(false)
    }
  }

  const handleConfirmImport = async () => {
    if (!previewData || previewData.rows.length === 0) {
      onNotify('No valid products to import.', 'warning')
      return
    }

    const importApi = window.patoraDesktop?.import
    if (!importApi?.executeProducts) {
      onNotify('Excel import execution is supported in the desktop application runtime.', 'warning')
      return
    }

    try {
      setStep('importing')
      const res = await importApi.executeProducts({ products: previewData.rows })
      setImportResult(res)
      setStep('complete')
      await onSuccess()
      onNotify(`Successfully imported ${res.importedCount} products into database.`, 'success')
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Product import failed.', 'error')
      setStep('preview')
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, backgroundColor: 'rgba(15, 23, 42, 0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div role="dialog" aria-modal="true" aria-labelledby="import-excel-title" style={{ backgroundColor: '#ffffff', borderRadius: 16, width: '100%', maxWidth: 840, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', overflow: 'hidden' }}>
        <div style={{ backgroundColor: '#0F2A44', padding: '20px 24px', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ padding: 8, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 20 }}></div>
            <div>
              <div id="import-excel-title" style={{ fontSize: 18, fontWeight: 700 }}>Import Products from Excel / CSV</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>Murali Traders — Pipes & Tubes Trading Inventory Migration</div>
            </div>
          </div>
          {step !== 'importing' && (
            <button aria-label="Close import modal" onClick={handleReset} style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer', opacity: 0.8, fontSize: 18 }}>
              ✕
            </button>
          )}
        </div>

        <div style={{ padding: 24, overflowY: 'auto', flex: 1 }}>
          {step === 'select' && (
            <div style={{ textAlign: 'center', padding: '40px 20px' }}>
              <div style={{ width: 72, height: 72, borderRadius: '50%', backgroundColor: '#EEF4FB', color: '#1D5FA7', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px auto', fontSize: 32 }}>
                
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 700, color: '#0F172A', marginBottom: 8 }}>Select Client Excel File</h3>
              <p style={{ fontSize: 14, color: '#64748B', maxWidth: 480, margin: '0 auto 24px auto', lineHeight: 1.5 }}>
                Select an <code>.xlsx</code>, <code>.xls</code>, or <code>.csv</code> inventory spreadsheet containing item names, codes, stock quantities, and rates.
              </p>
              <button onClick={() => void handleSelectFile()} disabled={loading} style={{ backgroundColor: '#0F2A44', color: '#ffffff', padding: '12px 28px', borderRadius: 10, fontWeight: 600, border: 'none', cursor: 'pointer', fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 10, opacity: loading ? 0.7 : 1 }}>
                <span></span>
                {loading ? 'Reading File...' : 'Choose Excel File'}
              </button>
            </div>
          )}

          {step === 'preview' && previewData && (
            <div>
              <div style={{ backgroundColor: '#F6F8FA', border: '1px solid #E2E8F0', borderRadius: 12, padding: 16, marginBottom: 20, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
                <div>
                  <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>FILE SHEET</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {previewData.sheetName}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>TOTAL ROWS</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', marginTop: 2 }}>{previewData.totalRows}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: '#1D5FA7', fontWeight: 600 }}>VALID TO IMPORT</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#1D5FA7', marginTop: 2 }}>{previewData.validCount}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: '#0F2A44', fontWeight: 600 }}>SKIPPED ROWS</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0F2A44', marginTop: 2 }}>{previewData.skippedDetails.length}</div>
                </div>
              </div>

              {previewData.skippedDetails.length > 0 && (
                <div style={{ backgroundColor: '#F1F5F9', border: '1px solid #CBD5E1', borderRadius: 10, padding: 12, marginBottom: 16, fontSize: 12, color: '#0F2A44' }}>
                  <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    Skipped Records Summary ({previewData.skippedDetails.length})
                  </div>
                  <div style={{ maxHeight: 72, overflowY: 'auto' }}>
                    {previewData.skippedDetails.slice(0, 5).map((s, idx) => (
                      <div key={idx}>Row {s.rowNumber}: {s.reason}</div>
                    ))}
                    {previewData.skippedDetails.length > 5 && <div>+ {previewData.skippedDetails.length - 5} more skipped rows</div>}
                  </div>
                </div>
              )}

              <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', marginBottom: 8 }}>
                Import Preview ({previewData.rows.length} Ready Products)
              </div>
              <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden', maxHeight: 280, overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead style={{ backgroundColor: '#F1F5F9', position: 'sticky', top: 0 }}>
                    <tr>
                      <th style={{ padding: '8px 12px', textAlign: 'left', color: '#475569' }}>#</th>
                      <th style={{ padding: '8px 12px', textAlign: 'left', color: '#475569' }}>SKU</th>
                      <th style={{ padding: '8px 12px', textAlign: 'left', color: '#475569' }}>Product Name</th>
                      <th style={{ padding: '8px 12px', textAlign: 'left', color: '#475569' }}>Brand</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right', color: '#475569' }}>Purchase</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right', color: '#475569' }}>Selling</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right', color: '#475569' }}>Stock</th>
                      <th style={{ padding: '8px 12px', textAlign: 'left', color: '#475569' }}>Unit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewData.rows.map((r, i) => (
                      <tr key={`${r.sku}-${r.rowNumber}`} style={{ borderBottom: '1px solid #F1F5F9', backgroundColor: i % 2 === 0 ? '#ffffff' : '#F6F8FA' }}>
                        <td style={{ padding: '8px 12px', color: '#94A3B8' }}>{r.rowNumber}</td>
                        <td style={{ padding: '8px 12px', fontWeight: 600, color: '#0F172A' }}>{r.sku}</td>
                        <td style={{ padding: '8px 12px', color: '#0F172A' }}>{r.name}</td>
                        <td style={{ padding: '8px 12px', color: '#64748B' }}>{r.brand}</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', color: '#64748B' }}>₹{r.purchaseRate}</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600, color: '#0F2A44' }}>₹{r.sellingRate}</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, color: '#1D5FA7' }}>{r.openingStock}</td>
                        <td style={{ padding: '8px 12px', color: '#64748B' }}>{r.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {step === 'importing' && (
            <div style={{ textAlign: 'center', padding: '60px 20px' }}>
              <div style={{ width: 64, height: 64, borderRadius: '50%', border: '4px solid #E2E8F0', borderTopColor: '#0F2A44', animation: 'spin 1s linear infinite', margin: '0 auto 20px auto' }} />
              <h3 style={{ fontSize: 18, fontWeight: 700, color: '#0F172A', marginBottom: 8 }}>Importing Products into Database...</h3>
              <p style={{ fontSize: 14, color: '#64748B' }}>Executing SQLite transaction and creating opening stock records. Please wait.</p>
            </div>
          )}

          {step === 'complete' && importResult && (
            <div style={{ textAlign: 'center', padding: '30px 20px' }}>
              <div style={{ width: 64, height: 64, borderRadius: '50%', backgroundColor: '#E8EDF2', color: '#1D5FA7', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto', fontSize: 32 }}>
                ✓
              </div>
              <h3 style={{ fontSize: 20, fontWeight: 800, color: '#0F172A', marginBottom: 6 }}>Product Import Complete</h3>
              <p style={{ fontSize: 13, color: '#64748B', marginBottom: 24 }}>
                All validated products have been imported into the SQLite local database cleanly with transaction verification.
              </p>
              <div style={{ backgroundColor: '#F6F8FA', border: '1px solid #E2E8F0', borderRadius: 12, padding: 16, maxWidth: 460, margin: '0 auto 24px auto', textAlign: 'left', fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #E2E8F0' }}>
                  <span style={{ color: '#64748B' }}>Imported Products Count:</span>
                  <span style={{ fontWeight: 700, color: '#1D5FA7' }}>{importResult.importedCount}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #E2E8F0' }}>
                  <span style={{ color: '#64748B' }}>SQLite Transaction Status:</span>
                  <span style={{ fontWeight: 700, color: '#0F172A' }}>COMMITTED</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                  <span style={{ color: '#64748B' }}>Safety Backup:</span>
                  <span style={{ fontWeight: 600, color: '#0F2A44', fontSize: 11, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {importResult.safetyBackupPath}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div style={{ padding: '16px 24px', backgroundColor: '#F6F8FA', borderTop: '1px solid #E2E8F0', display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
          {step === 'preview' && (
            <>
              <button onClick={() => void handleSelectFile()} style={{ backgroundColor: '#ffffff', color: '#475569', border: '1px solid #CBD5E1', padding: '10px 18px', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 13 }}>
                Change File
              </button>
              <button
                onClick={() => void handleConfirmImport()}
                disabled={!previewData || previewData.rows.length === 0}
                style={{ backgroundColor: '#1D5FA7', color: '#ffffff', border: 'none', padding: '10px 22px', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 13, opacity: !previewData || previewData.rows.length === 0 ? 0.5 : 1 }}
              >
                Confirm & Import {previewData?.rows.length} Products →
              </button>
            </>
          )}
          {step === 'complete' && (
            <button onClick={handleReset} style={{ backgroundColor: '#0F2A44', color: '#ffffff', border: 'none', padding: '10px 24px', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 13 }}>
              Done & View Products
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

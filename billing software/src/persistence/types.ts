export type SQLiteValue = string | number | null
export interface SQLiteCommand { sql: string; params?: SQLiteValue[] }

export interface SQLiteBridge {
  execute(command: SQLiteCommand): Promise<void>
  query<T extends Record<string, unknown>>(command: SQLiteCommand): Promise<T[]>
  transaction(commands: SQLiteCommand[]): Promise<void>
  backup?(customPath?: string): Promise<{ canceled: boolean; path?: string; sizeBytes?: number; timestamp?: string }>
  restore?(customPath?: string): Promise<{ canceled: boolean; restored?: boolean; path?: string; safetyBackup?: string }>
}

export interface SQLiteSyncBridge {
  execute(command: SQLiteCommand): boolean
  query<T extends Record<string, unknown>>(command: SQLiteCommand): T[]
  beginTransaction(): boolean
  commitTransaction(): boolean
  rollbackTransaction(): boolean
}

export type DatabaseRuntime = 'browser' | 'desktop-sqlite'

export interface ExportPayload {
  defaultFilename?: string
  sheetName?: string
  title?: string
  headers: string[]
  rows: (string | number | boolean | null | undefined)[][]
  customPath?: string
}

export interface ExportResult {
  canceled: boolean
  path?: string
  sizeBytes?: number
}

export interface ExportBridge {
  csv(payload: ExportPayload): Promise<ExportResult>
  excel(payload: ExportPayload): Promise<ExportResult>
  pdf(payload: ExportPayload): Promise<ExportResult>
}

export interface SystemInfo {
  app: { name: string; version: string }
  runtime: { electron: string; chrome: string; node: string }
  system: { platform: string; release: string; arch: string }
  database: { sqliteVersion: string; path: string; sizeBytes: number; migrationVersion: number }
  paths: { userData: string }
}

export interface SystemBridge {
  getInfo(): Promise<SystemInfo>
}

export interface ParsedProductRow {
  rowNumber: number
  id?: string
  sku: string
  name: string
  brand: string
  category: string
  unit: string
  purchaseRate: number
  sellingRate: number
  mrp: number
  gstPct: number
  openingStock: number
  minStock: number
  location: string
  supplier: string
  warningNote?: string
}

export interface ImportPreviewData {
  filePath: string
  sheetName: string
  sheets: string[]
  totalRows: number
  validCount: number
  duplicateCount: number
  warningCount: number
  rows: ParsedProductRow[]
  duplicateSkus: string[]
  skippedDetails: Array<{ rowNumber: number; reason: string }>
}

export interface ImportExecutePayload {
  products: ParsedProductRow[]
}

export interface ImportExecuteResult {
  success: boolean
  importedCount: number
  safetyBackupPath: string
}

export interface ImportBridge {
  selectFile(): Promise<{ canceled: boolean; filePath?: string }>
  parseExcel(filePath: string): Promise<ImportPreviewData>
  executeProducts(payload: ImportExecutePayload): Promise<ImportExecuteResult>
}

export interface BusinessDataManifest {
  format: string
  formatVersion: number
  application: string
  applicationVersion: string
  exportedAt: string
  schemaVersion: number
  recordCounts: Record<string, number>
  checksum: string
}

export interface BusinessDataExportResult {
  canceled: boolean
  path?: string
  sizeBytes?: number
  recordCounts?: Record<string, number>
  timestamp?: string
  manifest?: BusinessDataManifest
}

export interface BusinessDataImportPreview {
  canceled: boolean
  filePath?: string
  manifest?: BusinessDataManifest
  recordSummary?: Record<string, number>
  exportedAt?: string
}

export interface BusinessDataImportResult {
  success: boolean
  importedCounts?: Record<string, number>
  safetyBackupPath?: string
}

export interface BusinessDataBridge {
  export(customPath?: string): Promise<BusinessDataExportResult>
  selectImport(customPath?: string): Promise<BusinessDataImportPreview>
  executeImport(filePath: string): Promise<BusinessDataImportResult>
}

export type EffectiveAccessState =
  | 'TRIAL_ACTIVE'
  | 'ACTIVE'
  | 'OFFLINE_GRACE'
  | 'VERIFICATION_REQUIRED'
  | 'EXPIRED'
  | 'BLOCKED'
  | 'DEACTIVATED'
  | 'PENDING'
  | 'ERROR_SAFE'

export interface LicenseAccessPolicy {
  accessState: EffectiveAccessState
  isLimitedAccess: boolean
  canPerformWriteOperation: boolean
  restrictionReason: string | null
  bannerMessage: string | null
  bannerType: 'success' | 'info' | 'warning' | 'error'
  offlineGraceRemainingDays: number
  daysRemaining: number
}

export interface LicensingStatusSummary {
  initialized: boolean
  mode: string
  status: string
  licenseKey?: string | null
  maskedLicenseKey?: string | null
  trialEndsAt?: string | null
  activatedAt?: string | null
  expiresAt?: string | null
  daysRemaining: number
  cloudReachable: boolean
  offlineGraceUntil?: string | null
  offlineGraceRemainingDays: number
  isWithinGrace: boolean
  lastValidatedAt?: string | null
  deviceFingerprint?: string | null
  accessPolicy?: LicenseAccessPolicy
}

export interface ActivationResult {
  success: boolean
  message?: string
  error?: string
  code?: string
  state?: LicensingStatusSummary
}

export interface RefreshResult {
  success: boolean
  offline?: boolean
  message?: string
  error?: string
  code?: string
  state?: LicensingStatusSummary
}

export interface LicensingBridge {
  getStatus(): Promise<LicensingStatusSummary>
  activate(activationKey: string): Promise<ActivationResult>
  refresh(): Promise<RefreshResult>
  getAccessPolicy(): Promise<LicenseAccessPolicy>
}

export interface HeartbeatStatus {
  enabled: boolean
  running: boolean
  intervalMs?: number
  lastAttemptAt?: string | null
  lastSuccessAt?: string | null
  cloudReachable: boolean
  consecutiveFailures: number
  lastError?: string | null
  isOnline?: boolean
}

export interface MonitoringBridge {
  getHeartbeatStatus(): Promise<HeartbeatStatus>
}

declare global {
  interface Window {
    patoraDesktop?: {
      sqlite?: SQLiteBridge
      sqliteSync?: SQLiteSyncBridge
      export?: ExportBridge
      system?: SystemBridge
      import?: ImportBridge
      businessData?: BusinessDataBridge
      licensing?: LicensingBridge
      monitoring?: MonitoringBridge
    }
  }
}

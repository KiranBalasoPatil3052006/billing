export type ValidationErrors<T extends string = string> = Partial<Record<T, string>>

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function required(value: string, message: string): string | undefined {
  return value.trim() ? undefined : message
}

export function nonNegativeNumber(value: string, message: string): string | undefined {
  if (!value.trim()) return message
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? undefined : message
}

export function positiveNumber(value: string, message: string): string | undefined {
  if (!value.trim()) return message
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? undefined : message
}

export function isValidGstin(gstin: string): boolean {
  return GSTIN_REGEX.test(gstin.trim().toUpperCase())
}

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim())
}

export function localDateISO(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function firstValidationError<T extends string>(errors: ValidationErrors<T>): string | undefined {
  return Object.values(errors).find((error): error is string => Boolean(error))
}

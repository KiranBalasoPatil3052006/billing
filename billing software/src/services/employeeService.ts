import type { Department, Employee, EmployeeStatus } from '../types/employees'
import { sqliteAvailable, sqlExecute, sqlQuery, parseJson, json } from '../persistence/sqliteHelpers'
import { requirePermission } from './authService'
import { isValidEmail, localDateISO } from '../shared/validation'

const memoryEmployees = new Map<string, Employee>()

function nextEmployeeId(ids: string[]): string {
  let max = 0
  for (const id of ids) {
    const match = id.match(/(\d+)$/)
    if (match) {
      const n = Number(match[1])
      if (Number.isFinite(n) && n > max) max = n
    }
  }
  return `EMP-${String(max + 1).padStart(3, '0')}`
}

function fromRow(row: Record<string, unknown>): Employee {
  const attendance = parseJson<{ days?: number; leaves?: number }>(row.attendance_json, {})
  return {
    id: String(row.id),
    name: String(row.name),
    designation: String(row.role),
    department: String(row.department) as Department,
    phone: String(row.phone),
    email: row.email ? String(row.email) : '',
    address: row.address ? String(row.address) : '',
    doj: String(row.joining_date),
    salary: Number(row.salary) || 0,
    status: String(row.status) as EmployeeStatus,
    pan: row.pan ? String(row.pan) : undefined,
    bankAccount: row.bank_account ? String(row.bank_account) : undefined,
    bankIFSC: row.ifsc ? String(row.ifsc) : undefined,
    bankName: row.notes ? parseJson<{ bankName?: string }>(row.notes, {}).bankName : undefined,
    attendanceDays: Math.max(0, Number(attendance.days ?? 0)),
    leavesTaken: Math.max(0, Number(attendance.leaves ?? 0)),
  }
}

export interface CreateEmployeeInput {
  name: string
  designation: string
  department: Department
  phone: string
  email?: string
  address?: string
  doj?: string
  salary: number
  status?: EmployeeStatus
  pan?: string
  bankAccount?: string
  bankIFSC?: string
  bankName?: string
  attendanceDays?: number
  leavesTaken?: number
}

function validateEmployee(input: Partial<CreateEmployeeInput>) {
  if (input.name !== undefined && !input.name.trim()) throw new Error('Employee name is required.')
  if (input.phone !== undefined && !input.phone.trim()) throw new Error('Phone number is required.')
  if (input.designation !== undefined && !input.designation.trim()) throw new Error('Designation is required.')
  if (input.email && !isValidEmail(input.email)) throw new Error('Enter a valid email address.')
  if (input.salary !== undefined && (!Number.isFinite(input.salary) || input.salary < 0)) {
    throw new Error('Salary must be a valid non-negative number.')
  }
}

export const employeeService = {
  async listEmployees(): Promise<Employee[]> {
    if (sqliteAvailable()) {
      return sqlQuery<Record<string, unknown>>('SELECT * FROM employees ORDER BY rowid DESC').map(fromRow)
    }
    return [...memoryEmployees.values()].map(e => ({ ...e }))
  },
  async getEmployee(id: string): Promise<Employee | null> {
    if (sqliteAvailable()) {
      const row = sqlQuery<Record<string, unknown>>('SELECT * FROM employees WHERE id = ?', [id])[0]
      return row ? fromRow(row) : null
    }
    const found = memoryEmployees.get(id)
    return found ? { ...found } : null
  },
  async createEmployee(input: CreateEmployeeInput): Promise<Employee> {
    requirePermission('employees.manage')
    validateEmployee(input)
    const existing = await this.listEmployees()
    const id = nextEmployeeId(existing.map(e => e.id))
    const nowIso = new Date().toISOString()
    const employee: Employee = {
      id,
      name: input.name.trim(),
      designation: input.designation.trim(),
      department: input.department,
      phone: input.phone.trim(),
      email: input.email?.trim() ?? '',
      address: input.address?.trim() ?? '',
      doj: input.doj || localDateISO(),
      salary: input.salary,
      status: input.status ?? 'active',
      pan: input.pan?.trim().toUpperCase() || undefined,
      bankAccount: input.bankAccount?.trim() || undefined,
      bankIFSC: input.bankIFSC?.trim().toUpperCase() || undefined,
      bankName: input.bankName?.trim() || undefined,
      attendanceDays: Math.max(0, input.attendanceDays ?? 0),
      leavesTaken: Math.max(0, input.leavesTaken ?? 0),
    }

    if (sqliteAvailable()) {
      sqlExecute(
        'INSERT INTO employees (id, name, phone, email, address, role, department, joining_date, salary, status, pan, bank_account, ifsc, notes, attendance_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          employee.id,
          employee.name,
          employee.phone,
          employee.email || null,
          employee.address || null,
          employee.designation,
          employee.department,
          employee.doj,
          employee.salary,
          employee.status,
          employee.pan ?? null,
          employee.bankAccount ?? null,
          employee.bankIFSC ?? null,
          employee.bankName ? json({ bankName: employee.bankName }) : null,
          json({ days: employee.attendanceDays, leaves: employee.leavesTaken }),
          nowIso,
          nowIso,
        ]
      )
    } else {
      memoryEmployees.set(id, employee)
    }
    return { ...employee }
  },
  async updateEmployee(id: string, changes: Partial<Omit<Employee, 'id'>>): Promise<Employee> {
    requirePermission('employees.manage')
    const current = await this.getEmployee(id)
    if (!current) throw new Error('Employee was not found.')
    validateEmployee(changes)
    const updated: Employee = {
      ...current,
      ...changes,
      id,
      attendanceDays: Math.max(0, changes.attendanceDays ?? current.attendanceDays),
      leavesTaken: Math.max(0, changes.leavesTaken ?? current.leavesTaken),
    }
    if (sqliteAvailable()) {
      sqlExecute(
        'UPDATE employees SET name=?, phone=?, email=?, address=?, role=?, department=?, joining_date=?, salary=?, status=?, pan=?, bank_account=?, ifsc=?, notes=?, attendance_json=?, updated_at=? WHERE id=?',
        [
          updated.name,
          updated.phone,
          updated.email || null,
          updated.address || null,
          updated.designation,
          updated.department,
          updated.doj,
          updated.salary,
          updated.status,
          updated.pan ?? null,
          updated.bankAccount ?? null,
          updated.bankIFSC ?? null,
          updated.bankName ? json({ bankName: updated.bankName }) : null,
          json({ days: updated.attendanceDays, leaves: updated.leavesTaken }),
          new Date().toISOString(),
          id,
        ]
      )
    } else {
      memoryEmployees.set(id, updated)
    }
    return { ...updated }
  },
  async setStatus(id: string, status: EmployeeStatus): Promise<Employee> {
    return this.updateEmployee(id, { status })
  },
}

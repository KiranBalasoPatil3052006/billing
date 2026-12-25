export type Department = 'sales' | 'accounts' | 'warehouse' | 'delivery' | 'management' | 'support'
export type EmployeeStatus = 'active' | 'inactive' | 'on_leave'

export interface Employee {
  id: string
  name: string
  designation: string
  department: Department
  phone: string
  email: string
  address: string
  doj: string
  salary: number
  status: EmployeeStatus
  pan?: string
  bankAccount?: string
  bankIFSC?: string
  bankName?: string
  attendanceDays: number
  leavesTaken: number
}

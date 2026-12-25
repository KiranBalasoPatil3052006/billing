import { useEffect, useState } from 'react';
import type { Employee, EmployeeStatus } from '../../types/employees';
import {
  EMPLOYEE_DEPT_CONFIG as DEPT_CONFIG,
  EMPLOYEE_STATUS_CONFIG as STATUS_CONFIG,
  getInitials,
  formatCurrency,
} from '../../constants/employees';

interface EmployeeDetailDrawerProps {
  employee: Employee;
  onClose: () => void;
  onEdit: () => void;
  onUpdate: (id: string, changes: { attendanceDays?: number; leavesTaken?: number; status?: EmployeeStatus }) => Promise<void>;
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

type Tab = 'profile' | 'attendance' | 'salary-history';

const WORKING_DAYS = 26;

function calcSalaryBreakdown(salary: number) {
  const basic = Math.round(salary * 0.5);
  const hra = Math.round(salary * 0.3);
  const conveyance = Math.round(salary * 0.1);
  const other = salary - basic - hra - conveyance;
  const pf = Math.round(basic * 0.12);
  const esic = salary <= 21000 ? Math.round(salary * 0.0075) : 0;
  const tds = salary > 40000 ? Math.round(salary * 0.05) : 0;
  const deductions = pf + esic + tds;
  const net = salary - deductions;
  return { basic, hra, conveyance, other, pf, esic, tds, deductions, gross: salary, net };
}

export default function EmployeeDetailDrawer({ employee: emp, onClose, onEdit, onUpdate, onAction }: EmployeeDetailDrawerProps) {
  const [tab, setTab] = useState<Tab>('profile');
  const [hoveredBtn, setHoveredBtn] = useState<string | null>(null);
  const [attendanceDays, setAttendanceDays] = useState(String(emp.attendanceDays));
  const [leavesTaken, setLeavesTaken] = useState(String(emp.leavesTaken));
  const [statusVal, setStatusVal] = useState<EmployeeStatus>(emp.status);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setAttendanceDays(String(emp.attendanceDays));
    setLeavesTaken(String(emp.leavesTaken));
    setStatusVal(emp.status);
  }, [emp.id, emp.attendanceDays, emp.leavesTaken, emp.status]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const dept = DEPT_CONFIG[emp.department] ?? DEPT_CONFIG.support;
  const status = STATUS_CONFIG[emp.status] ?? STATUS_CONFIG.active;
  const sb = calcSalaryBreakdown(emp.salary);
  const absentCount = Math.max(0, WORKING_DAYS - emp.attendanceDays - emp.leavesTaken);
  const currentMonthLabel = new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  const presentPct = Math.min(100, Math.max(0, (emp.attendanceDays / WORKING_DAYS) * 100));
  const leavePct = Math.min(100 - presentPct, Math.max(0, (emp.leavesTaken / WORKING_DAYS) * 100));

  const handleSaveAttendance = async () => {
    const days = Number(attendanceDays);
    const leaves = Number(leavesTaken);
    if (!Number.isFinite(days) || days < 0 || days > 31) {
      onAction('Present days must be between 0 and 31.', 'error');
      return;
    }
    if (!Number.isFinite(leaves) || leaves < 0 || leaves > 31) {
      onAction('Leaves taken must be between 0 and 31.', 'error');
      return;
    }
    setSaving(true);
    try {
      await onUpdate(emp.id, { attendanceDays: Math.round(days), leavesTaken: Math.round(leaves), status: statusVal });
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Failed to update attendance.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', zIndex: 50 }} />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Employee Details: ${emp.name}`}
        style={{
          position: 'fixed', top: 0, right: 0, bottom: 0,
          width: 700, background: '#FFFFFF', zIndex: 51,
          display: 'flex', flexDirection: 'column', boxShadow: '-8px 0 32px rgba(0,0,0,0.12)',
          fontFamily: 'inherit',
        }}
      >
        {/* Header */}
        <div style={{ background: '#0F2A44', padding: '20px 24px', display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, fontWeight: 700, color: '#FFFFFF', flexShrink: 0 }}>
            {getInitials(emp.name)}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#FFFFFF' }}>{emp.name}</div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)', marginTop: 2 }}>{emp.designation} · {emp.id}</div>
            <div style={{ marginTop: 6, display: 'flex', gap: 8 }}>
              <span style={{ background: 'rgba(255,255,255,0.15)', color: '#FFFFFF', fontSize: 11, fontWeight: 600, padding: '2px 10px', borderRadius: 20 }}>
                {dept.icon} {dept.label}
              </span>
              <span style={{ background: status.bg, color: status.color, fontSize: 11, fontWeight: 600, padding: '2px 10px', borderRadius: 20 }}>
                {status.label}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={onEdit}
              onMouseEnter={() => setHoveredBtn('edit')}
              onMouseLeave={() => setHoveredBtn(null)}
              style={{
                padding: '7px 14px',
                border: '1px solid rgba(255,255,255,0.35)',
                borderRadius: 7,
                background: hoveredBtn === 'edit' ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.12)',
                color: '#FFFFFF', fontSize: 12, fontWeight: 500, cursor: 'pointer',
              }}
            >
              Edit
            </button>
            <button
              onClick={() => window.print()}
              onMouseEnter={() => setHoveredBtn('slip')}
              onMouseLeave={() => setHoveredBtn(null)}
              style={{
                padding: '7px 14px',
                border: '1px solid rgba(255,255,255,0.35)',
                borderRadius: 7,
                background: hoveredBtn === 'slip' ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.12)',
                color: '#FFFFFF', fontSize: 12, fontWeight: 500, cursor: 'pointer',
              }}
            >
              Print Slip
            </button>
            <button
              aria-label="Close"
              onClick={onClose}
              onMouseEnter={() => setHoveredBtn('close')}
              onMouseLeave={() => setHoveredBtn(null)}
              style={{ width: 34, height: 34, border: '1px solid rgba(255,255,255,0.35)', borderRadius: 7, background: hoveredBtn === 'close' ? 'rgba(255,255,255,0.25)' : 'transparent', color: '#FFFFFF', fontSize: 18, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              ×
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid #E2E8F0', background: '#FFFFFF' }}>
          {([['profile', 'Profile'], ['attendance', 'Attendance'], ['salary-history', 'Salary History']] as [Tab, string][]).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              style={{
                padding: '12px 20px',
                border: 'none',
                borderBottom: tab === id ? '2px solid #0F2A44' : '2px solid transparent',
                background: 'transparent',
                color: tab === id ? '#0F2A44' : '#64748B',
                fontWeight: tab === id ? 600 : 400,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
          {tab === 'profile' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div style={{ background: '#F6F8FA', borderRadius: 10, padding: 20 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', marginBottom: 14 }}>Personal & Employment Details</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  {[
                    { label: 'Date of Joining', value: emp.doj },
                    { label: 'Department', value: dept.label },
                    { label: 'Phone', value: emp.phone },
                    { label: 'Email', value: emp.email || '—' },
                    { label: 'PAN', value: emp.pan || '—' },
                    { label: 'Bank Name', value: emp.bankName || '—' },
                    { label: 'Bank Account', value: emp.bankAccount ? `XXXX${emp.bankAccount.slice(-4)}` : '—' },
                    { label: 'IFSC Code', value: emp.bankIFSC || '—' },
                  ].map((f) => (
                    <div key={f.label}>
                      <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600, marginBottom: 2 }}>{f.label}</div>
                      <div style={{ fontSize: 13, color: '#0F172A', fontWeight: 500 }}>{f.value}</div>
                    </div>
                  ))}
                  <div style={{ gridColumn: 'span 2' }}>
                    <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600, marginBottom: 2 }}>Address</div>
                    <div style={{ fontSize: 13, color: '#0F172A' }}>{emp.address || '—'}</div>
                  </div>
                </div>
              </div>

              <div style={{ background: '#F6F8FA', borderRadius: 10, padding: 20 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', marginBottom: 14 }}>Attendance Summary — {currentMonthLabel}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 14 }}>
                  {[
                    { label: 'Present', value: emp.attendanceDays, color: '#0F2A44', bg: '#E8EDF2' },
                    { label: 'Leave', value: emp.leavesTaken, color: '#1D5FA7', bg: '#EEF4FB' },
                    { label: 'Absent (of 26)', value: absentCount, color: '#0F2A44', bg: '#E8EDF2' },
                  ].map(s => (
                    <div key={s.label} style={{ background: s.bg, borderRadius: 8, padding: '10px 14px', textAlign: 'center' }}>
                      <div style={{ fontSize: 22, fontWeight: 700, color: s.color }}>{s.value}</div>
                      <div style={{ fontSize: 11, color: s.color, fontWeight: 600, marginTop: 2 }}>{s.label}</div>
                    </div>
                  ))}
                </div>
                <div style={{ height: 10, background: '#E2E8F0', borderRadius: 5, overflow: 'hidden', display: 'flex' }}>
                  <div style={{ width: `${presentPct}%`, background: '#1D5FA7' }} />
                  <div style={{ width: `${leavePct}%`, background: '#1D5FA7' }} />
                  <div style={{ flex: 1, background: '#0F2A44' }} />
                </div>
              </div>

              <div style={{ background: '#EEF4FB', border: '1px solid #BDD4EE', borderRadius: 10, padding: 20 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0F2A44', marginBottom: 14 }}>Estimated Salary Breakdown — {currentMonthLabel}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                  {[
                    { label: 'Basic Salary', value: sb.basic },
                    { label: 'HRA', value: sb.hra },
                    { label: 'Conveyance', value: sb.conveyance },
                    { label: 'Other Allowance', value: sb.other },
                  ].map((r) => (
                    <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #BDD4EE' }}>
                      <span style={{ fontSize: 13, color: '#334155' }}>{r.label}</span>
                      <span style={{ fontSize: 13, fontWeight: 500, color: '#0F172A' }}>{formatCurrency(r.value)}</span>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #BDD4EE' }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#0F172A' }}>Gross Salary</span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#0F2A44' }}>{formatCurrency(sb.gross)}</span>
                  </div>
                  {sb.pf > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #BDD4EE' }}>
                      <span style={{ fontSize: 13, color: '#0F2A44' }}>PF Deduction (12%)</span>
                      <span style={{ fontSize: 13, color: '#0F2A44' }}>({formatCurrency(sb.pf)})</span>
                    </div>
                  )}
                  {sb.esic > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #BDD4EE' }}>
                      <span style={{ fontSize: 13, color: '#0F2A44' }}>ESIC (0.75%)</span>
                      <span style={{ fontSize: 13, color: '#0F2A44' }}>({formatCurrency(sb.esic)})</span>
                    </div>
                  )}
                  {sb.tds > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #BDD4EE' }}>
                      <span style={{ fontSize: 13, color: '#0F2A44' }}>TDS (est.)</span>
                      <span style={{ fontSize: 13, color: '#0F2A44' }}>({formatCurrency(sb.tds)})</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0 0' }}>
                    <span style={{ fontSize: 15, fontWeight: 700, color: '#0F172A' }}>Net Payable (est.)</span>
                    <span style={{ fontSize: 18, fontWeight: 800, color: '#0F2A44' }}>{formatCurrency(sb.net)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'attendance' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A' }}>Update Stored Attendance — {currentMonthLabel}</div>
              <div style={{ background: '#F6F8FA', border: '1px solid #E2E8F0', borderRadius: 10, padding: 20, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>
                <div>
                  <label htmlFor="emp-att-days" style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Present Days</label>
                  <input
                    id="emp-att-days"
                    type="number"
                    min={0}
                    max={31}
                    value={attendanceDays}
                    onChange={e => setAttendanceDays(e.target.value)}
                    style={{ width: '100%', height: 36, padding: '0 10px', border: '1px solid #E2E8F0', borderRadius: 7, fontSize: 13, background: '#FFFFFF', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label htmlFor="emp-att-leaves" style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Leaves Taken</label>
                  <input
                    id="emp-att-leaves"
                    type="number"
                    min={0}
                    max={31}
                    value={leavesTaken}
                    onChange={e => setLeavesTaken(e.target.value)}
                    style={{ width: '100%', height: 36, padding: '0 10px', border: '1px solid #E2E8F0', borderRadius: 7, fontSize: 13, background: '#FFFFFF', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label htmlFor="emp-att-status" style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Status</label>
                  <select
                    id="emp-att-status"
                    value={statusVal}
                    onChange={e => setStatusVal(e.target.value as EmployeeStatus)}
                    style={{ width: '100%', height: 36, padding: '0 10px', border: '1px solid #E2E8F0', borderRadius: 7, fontSize: 13, background: '#FFFFFF', boxSizing: 'border-box' }}
                  >
                    <option value="active">Active</option>
                    <option value="on_leave">On Leave</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: '#64748B' }}>
                  Stored daily logs are not tracked separately; counts are saved directly to this employee record.
                </span>
                <button
                  disabled={saving}
                  onClick={handleSaveAttendance}
                  style={{ padding: '8px 20px', border: 'none', borderRadius: 7, background: saving ? '#BDD4EE' : '#0F2A44', color: '#FFFFFF', fontSize: 13, fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer' }}
                >
                  {saving ? 'Saving…' : 'Save Attendance'}
                </button>
              </div>
            </div>
          )}

          {tab === 'salary-history' && (
            <div style={{ background: '#F6F8FA', border: '1px solid #E2E8F0', borderRadius: 10, padding: 36, textAlign: 'center' }}>
              <div style={{ fontSize: 32, marginBottom: 10 }}></div>
              <div style={{ fontSize: 15, fontWeight: 600, color: '#0F172A' }}>No payroll payouts recorded</div>
              <div style={{ fontSize: 13, color: '#64748B', marginTop: 6, maxWidth: 420, marginInline: 'auto' }}>
                Historical salary disbursement records are not stored yet. Use the Profile tab to view the current month salary estimate and record salary payments in Accounts → Journal.
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

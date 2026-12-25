import { useState } from 'react';
import type { Employee, Department, EmployeeStatus } from '../../types/employees';
import {
  EMPLOYEE_DEPT_CONFIG as DEPT_CONFIG,
  EMPLOYEE_STATUS_CONFIG as STATUS_CONFIG,
  getInitials,
  formatCurrency,
} from '../../constants/employees';

interface EmployeeListProps {
  employees: Employee[];
  loading?: boolean;
  onView: (emp: Employee) => void;
  onEdit: (emp: Employee) => void;
  onAddNew: () => void;
}

type ViewMode = 'table' | 'cards';

const WORKING_DAYS = 26;

export default function EmployeeList({ employees, loading = false, onView, onEdit, onAddNew }: EmployeeListProps) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<Department | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<EmployeeStatus | 'all'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);
  const [hoveredBtn, setHoveredBtn] = useState<string | null>(null);

  const filtered = employees.filter(e => {
    const q = search.trim().toLowerCase();
    const matchSearch = q === '' ||
      e.name.toLowerCase().includes(q) ||
      e.designation.toLowerCase().includes(q) ||
      e.id.toLowerCase().includes(q);
    const matchDept = deptFilter === 'all' || e.department === deptFilter;
    const matchStatus = statusFilter === 'all' || e.status === statusFilter;
    return matchSearch && matchDept && matchStatus;
  });

  const totalPayroll = employees.filter(e => e.status !== 'inactive').reduce((s, e) => s + e.salary, 0);
  const activeCount = employees.filter(e => e.status === 'active').length;
  const onLeave = employees.filter(e => e.status === 'on_leave').length;

  const kpis = [
    { label: 'Total Employees', value: employees.length.toString(), sub: `${activeCount} active`, color: '#0F2A44', bg: '#EEF4FB' },
    { label: 'Monthly Payroll', value: formatCurrency(totalPayroll), sub: 'All non-inactive staff', color: '#0F2A44', bg: '#F1F5F9' },
    { label: 'Active Staff', value: activeCount.toString(), sub: `of ${employees.length} total`, color: '#1D5FA7', bg: '#F1F5F9' },
    { label: 'On Leave', value: onLeave.toString(), sub: 'Current status', color: '#1D5FA7', bg: '#F6F8FA' },
  ];

  const departments: { key: Department | 'all'; label: string }[] = [
    { key: 'all', label: 'All Departments' },
    ...Object.entries(DEPT_CONFIG).map(([k, v]) => ({ key: k as Department, label: v.label })),
  ];

  function ActionBtn({ id, label, onClick }: { id: string; label: string; onClick: () => void }) {
    const isHov = hoveredBtn === id;
    return (
      <button
        onClick={onClick}
        onMouseEnter={() => setHoveredBtn(id)}
        onMouseLeave={() => setHoveredBtn(null)}
        style={{
          padding: '4px 10px',
          fontSize: 12,
          border: '1px solid #E2E8F0',
          borderRadius: 6,
          background: isHov ? '#F6F8FA' : '#FFFFFF',
          color: '#334155',
          cursor: 'pointer',
          fontWeight: 500,
          transition: 'background 0.12s',
        }}
      >
        {label}
      </button>
    );
  }

  const attendancePct = (days: number) => Math.min(100, Math.max(0, (days / WORKING_DAYS) * 100));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* KPI Strip */}
      <div style={{ padding: '16px 20px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, background: '#F6F8FA', borderBottom: '1px solid #E2E8F0' }}>
        {kpis.map((k, i) => (
          <div key={i} style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 42, height: 42, borderRadius: 10, background: k.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>
              {i === 0 ? '' : i === 1 ? '' : i === 2 ? '' : ''}
            </div>
            <div>
              <div style={{ fontSize: 11, color: '#64748B', fontWeight: 500 }}>{k.label}</div>
              <div style={{ fontSize: 19, fontWeight: 700, color: k.color, marginTop: 1 }}>{k.value}</div>
              <div style={{ fontSize: 11, color: '#64748B', marginTop: 1 }}>{k.sub}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div style={{ padding: '12px 20px', background: '#FFFFFF', borderBottom: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 15, color: '#64748B' }}></span>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search employees…"
            style={{ width: '100%', paddingLeft: 12, paddingRight: 10, height: 36, border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 13, color: '#0F172A', background: '#F6F8FA', outline: 'none', boxSizing: 'border-box' }}
          />
        </div>

        <select
          value={deptFilter}
          onChange={e => setDeptFilter(e.target.value as Department | 'all')}
          style={{ height: 36, padding: '0 10px', border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 13, color: '#334155', background: '#FFFFFF', cursor: 'pointer' }}
        >
          {departments.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
        </select>

        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value as EmployeeStatus | 'all')}
          style={{ height: 36, padding: '0 10px', border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 13, color: '#334155', background: '#FFFFFF', cursor: 'pointer' }}
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="on_leave">On Leave</option>
        </select>

        <div style={{ display: 'flex', border: '1px solid #E2E8F0', borderRadius: 8, overflow: 'hidden' }}>
          {(['table', 'cards'] as ViewMode[]).map(mode => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              style={{
                padding: '6px 14px',
                border: 'none',
                background: viewMode === mode ? '#0F2A44' : '#FFFFFF',
                color: viewMode === mode ? '#FFFFFF' : '#64748B',
                fontSize: 13,
                cursor: 'pointer',
                fontWeight: viewMode === mode ? 600 : 400,
              }}
            >
              {mode === 'table' ? '☰ Table' : '⊞ Cards'}
            </button>
          ))}
        </div>

        <button
          onClick={onAddNew}
          onMouseEnter={() => setHoveredBtn('add')}
          onMouseLeave={() => setHoveredBtn(null)}
          style={{
            height: 36,
            padding: '0 18px',
            background: hoveredBtn === 'add' ? '#0A1E31' : '#0F2A44',
            color: '#FFFFFF',
            border: 'none',
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'background 0.15s',
          }}
        >
          + Add Employee
        </button>
      </div>

      {/* Department Chips */}
      <div style={{ padding: '8px 20px', background: '#FFFFFF', borderBottom: '1px solid #E2E8F0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          onClick={() => setDeptFilter('all')}
          style={{
            padding: '4px 14px',
            borderRadius: 20,
            border: deptFilter === 'all' ? 'none' : '1px solid #E2E8F0',
            background: deptFilter === 'all' ? '#0F2A44' : '#FFFFFF',
            color: deptFilter === 'all' ? '#FFFFFF' : '#64748B',
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          All ({employees.length})
        </button>
        {Object.entries(DEPT_CONFIG).map(([k, v]) => {
          const count = employees.filter(e => e.department === k).length;
          const isActive = deptFilter === k;
          return (
            <button
              key={k}
              onClick={() => setDeptFilter(k as Department)}
              style={{
                padding: '4px 14px',
                borderRadius: 20,
                border: isActive ? 'none' : '1px solid #E2E8F0',
                background: isActive ? v.color : v.bg,
                color: isActive ? '#FFFFFF' : v.color,
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {v.icon} {v.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
        {loading ? (
          <div style={{ padding: 48, textAlign: 'center', color: '#64748B', fontSize: 14 }}>Loading employees…</div>
        ) : filtered.length === 0 ? (
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: 48, textAlign: 'center' }}>
            <div style={{ fontSize: 36, marginBottom: 8 }}></div>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#0F172A' }}>
              {employees.length === 0 ? 'No employees added yet' : 'No matching employees found'}
            </div>
            <div style={{ fontSize: 13, color: '#64748B', marginTop: 4 }}>
              {employees.length === 0 ? 'Click "+ Add Employee" to add your staff records.' : 'Try clearing your search or filters.'}
            </div>
          </div>
        ) : viewMode === 'table' ? (
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#F6F8FA' }}>
                  {['Employee', 'Department', 'Phone', 'Status', 'Salary', 'Attendance', 'Actions'].map(h => (
                    <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600, fontSize: 12, color: '#64748B', borderBottom: '1px solid #E2E8F0', whiteSpace: 'nowrap' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((emp) => {
                  const isHov = hoveredRow === emp.id;
                  const dept = DEPT_CONFIG[emp.department] ?? DEPT_CONFIG.support;
                  const status = STATUS_CONFIG[emp.status] ?? STATUS_CONFIG.active;
                  return (
                    <tr
                      key={emp.id}
                      style={{ background: isHov ? '#F6F8FA' : '#FFFFFF', transition: 'background 0.12s' }}
                      onMouseEnter={() => setHoveredRow(emp.id)}
                      onMouseLeave={() => setHoveredRow(null)}
                    >
                      <td style={{ padding: '10px 14px', borderBottom: '1px solid #F1F5F9' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{
                            width: 36, height: 36, borderRadius: '50%',
                            background: dept.bg, color: dept.color,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 13, fontWeight: 700, flexShrink: 0,
                          }}>
                            {getInitials(emp.name)}
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, color: '#0F172A' }}>{emp.name}</div>
                            <div style={{ fontSize: 11, color: '#64748B' }}>{emp.id} · {emp.designation}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '10px 14px', borderBottom: '1px solid #F1F5F9' }}>
                        <span style={{ background: dept.bg, color: dept.color, fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 20 }}>
                          {dept.icon} {dept.label}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', color: '#334155', borderBottom: '1px solid #F1F5F9' }}>{emp.phone}</td>
                      <td style={{ padding: '10px 14px', borderBottom: '1px solid #F1F5F9' }}>
                        <span style={{ background: status.bg, color: status.color, fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 20 }}>
                          {status.label}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', color: '#0F2A44', fontWeight: 600, borderBottom: '1px solid #F1F5F9' }}>
                        {formatCurrency(emp.salary)}
                      </td>
                      <td style={{ padding: '10px 14px', borderBottom: '1px solid #F1F5F9' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                          <div style={{ fontSize: 12, color: '#334155', fontWeight: 500 }}>{emp.attendanceDays}/{WORKING_DAYS} days</div>
                          <div style={{ width: 72, height: 5, background: '#F1F5F9', borderRadius: 3 }}>
                            <div style={{ width: `${attendancePct(emp.attendanceDays)}%`, height: '100%', background: emp.attendanceDays >= 24 ? '#1D5FA7' : emp.attendanceDays >= 18 ? '#1D5FA7' : '#0F2A44', borderRadius: 3 }} />
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '10px 14px', borderBottom: '1px solid #F1F5F9' }}>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <ActionBtn id={`view-${emp.id}`} label="View" onClick={() => onView(emp)} />
                          <ActionBtn id={`edit-${emp.id}`} label="Edit" onClick={() => onEdit(emp)} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
            {filtered.map((emp) => {
              const dept = DEPT_CONFIG[emp.department] ?? DEPT_CONFIG.support;
              const status = STATUS_CONFIG[emp.status] ?? STATUS_CONFIG.active;
              const isHov = hoveredRow === emp.id;
              return (
                <div
                  key={emp.id}
                  style={{
                    background: '#FFFFFF',
                    border: isHov ? '1px solid #1D5FA7' : '1px solid #E2E8F0',
                    borderRadius: 12,
                    padding: 18,
                    transition: 'all 0.15s',
                    boxShadow: isHov ? '0 4px 16px rgba(29, 95, 167,0.12)' : 'none',
                  }}
                  onMouseEnter={() => setHoveredRow(emp.id)}
                  onMouseLeave={() => setHoveredRow(null)}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
                    <div style={{ width: 48, height: 48, borderRadius: '50%', background: dept.bg, color: dept.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, fontWeight: 700 }}>
                      {getInitials(emp.name)}
                    </div>
                    <span style={{ background: status.bg, color: status.color, fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 20 }}>
                      {status.label}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, color: '#0F172A', fontSize: 14, marginBottom: 2 }}>{emp.name}</div>
                  <div style={{ fontSize: 12, color: '#64748B', marginBottom: 6 }}>{emp.designation}</div>
                  <span style={{ background: dept.bg, color: dept.color, fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20 }}>
                    {dept.icon} {dept.label}
                  </span>
                  <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 11, color: '#64748B' }}>Monthly Salary</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: '#0F2A44' }}>{formatCurrency(emp.salary)}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 11, color: '#64748B' }}>Attendance</div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>{emp.attendanceDays}/{WORKING_DAYS}</div>
                    </div>
                  </div>
                  <div style={{ marginTop: 8, height: 5, background: '#F1F5F9', borderRadius: 3 }}>
                    <div style={{ width: `${attendancePct(emp.attendanceDays)}%`, height: '100%', background: emp.attendanceDays >= 24 ? '#1D5FA7' : emp.attendanceDays >= 18 ? '#1D5FA7' : '#0F2A44', borderRadius: 3 }} />
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                    <button
                      onClick={() => onView(emp)}
                      style={{ flex: 1, padding: '8px 0', background: isHov ? '#0F2A44' : '#F6F8FA', color: isHov ? '#FFFFFF' : '#334155', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s' }}
                    >
                      View Details
                    </button>
                    <button
                      onClick={() => onEdit(emp)}
                      style={{ padding: '8px 14px', background: '#FFFFFF', color: '#334155', border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer' }}
                    >
                      Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={{ padding: '10px 20px', background: '#FFFFFF', borderTop: '1px solid #E2E8F0', fontSize: 12, color: '#64748B' }}>
        Showing {filtered.length} of {employees.length} employees
      </div>
    </div>
  );
}

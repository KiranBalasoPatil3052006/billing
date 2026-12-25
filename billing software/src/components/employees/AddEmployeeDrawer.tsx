import { useEffect, useState } from 'react';
import type { Department, Employee, EmployeeStatus } from '../../types/employees';
import { EMPLOYEE_DEPT_CONFIG as DEPT_CONFIG } from '../../constants/employees';
import type { CreateEmployeeInput } from '../../services/employeeService';
import { isValidEmail, localDateISO } from '../../shared/validation';

interface AddEmployeeDrawerProps {
  employee?: Employee | null;
  onClose: () => void;
  onSave: (data: CreateEmployeeInput) => Promise<void>;
}

interface FormData {
  name: string;
  designation: string;
  department: Department | '';
  doj: string;
  phone: string;
  email: string;
  address: string;
  status: EmployeeStatus;
  salary: string;
  pan: string;
  bankName: string;
  bankAccount: string;
  bankIFSC: string;
}

const makeInitial = (emp?: Employee | null): FormData => ({
  name: emp?.name ?? '',
  designation: emp?.designation ?? '',
  department: emp?.department ?? '',
  doj: emp?.doj ?? localDateISO(),
  phone: emp?.phone ?? '',
  email: emp?.email ?? '',
  address: emp?.address ?? '',
  status: emp?.status ?? 'active',
  salary: emp ? String(emp.salary) : '',
  pan: emp?.pan ?? '',
  bankName: emp?.bankName ?? '',
  bankAccount: emp?.bankAccount ?? '',
  bankIFSC: emp?.bankIFSC ?? '',
});

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 5 }}>
        {label}{required && <span style={{ color: '#0F2A44', marginLeft: 2 }}>*</span>}
      </label>
      {children}
    </div>
  );
}

const inputStyle = (focused: boolean): React.CSSProperties => ({
  width: '100%',
  height: 36,
  padding: '0 10px',
  border: focused ? '1.5px solid #1D5FA7' : '1px solid #E2E8F0',
  borderRadius: 7,
  fontSize: 13,
  color: '#0F172A',
  background: '#FFFFFF',
  outline: 'none',
  boxSizing: 'border-box',
  transition: 'border 0.15s',
});

const textareaStyle = (focused: boolean): React.CSSProperties => ({
  width: '100%',
  padding: '8px 10px',
  border: focused ? '1.5px solid #1D5FA7' : '1px solid #E2E8F0',
  borderRadius: 7,
  fontSize: 13,
  color: '#0F172A',
  background: '#FFFFFF',
  outline: 'none',
  boxSizing: 'border-box',
  resize: 'none',
  fontFamily: 'inherit',
  transition: 'border 0.15s',
});

function SectionHeader({ title, icon }: { title: string; icon: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, paddingBottom: 10, borderBottom: '1px solid #E2E8F0' }}>
      <span style={{ fontSize: 16 }}>{icon}</span>
      <span style={{ fontSize: 14, fontWeight: 700, color: '#0F172A' }}>{title}</span>
    </div>
  );
}

export default function AddEmployeeDrawer({ employee, onClose, onSave }: AddEmployeeDrawerProps) {
  const [form, setForm] = useState<FormData>(() => makeInitial(employee));
  const [focused, setFocused] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof FormData | 'form', string>>>({});
  const [saving, setSaving] = useState(false);
  const [hoveredBtn, setHoveredBtn] = useState<string | null>(null);

  const isEdit = Boolean(employee);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  function set(field: keyof FormData, value: string) {
    setForm(prev => ({ ...prev, [field]: value }));
    if (errors[field] || errors.form) setErrors(prev => ({ ...prev, [field]: undefined, form: undefined }));
  }

  function validate(): boolean {
    const errs: Partial<Record<keyof FormData, string>> = {};
    if (!form.name.trim()) errs.name = 'Name is required';
    if (!form.designation.trim()) errs.designation = 'Designation is required';
    if (!form.department) errs.department = 'Department is required';
    if (!form.doj) errs.doj = 'Date of joining is required';
    if (!form.phone.trim()) errs.phone = 'Phone is required';
    else if (!/^\d{10}$/.test(form.phone.trim())) errs.phone = 'Enter 10-digit phone number';
    if (form.email.trim() && !isValidEmail(form.email.trim())) errs.email = 'Enter a valid email address';
    if (!form.salary.trim()) errs.salary = 'Salary is required';
    else if (!Number.isFinite(Number(form.salary)) || Number(form.salary) <= 0) errs.salary = 'Enter a valid salary';
    if (form.pan.trim() && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(form.pan.trim().toUpperCase())) errs.pan = 'Invalid PAN format';
    if (form.bankIFSC.trim() && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(form.bankIFSC.trim().toUpperCase())) errs.bankIFSC = 'Invalid IFSC format';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSave() {
    if (saving || !validate()) return;
    setSaving(true);
    try {
      await onSave({
        name: form.name.trim(),
        designation: form.designation.trim(),
        department: form.department as Department,
        doj: form.doj,
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        address: form.address.trim() || undefined,
        status: form.status,
        salary: Number(form.salary),
        pan: form.pan.trim().toUpperCase() || undefined,
        bankName: form.bankName.trim() || undefined,
        bankAccount: form.bankAccount.trim() || undefined,
        bankIFSC: form.bankIFSC.trim().toUpperCase() || undefined,
        attendanceDays: employee?.attendanceDays ?? 0,
        leavesTaken: employee?.leavesTaken ?? 0,
      });
    } catch (err) {
      setErrors(prev => ({ ...prev, form: err instanceof Error ? err.message : 'Failed to save employee.' }));
    } finally {
      setSaving(false);
    }
  }

  function inputProps(field: keyof FormData) {
    return {
      value: form[field] as string,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => set(field, e.target.value),
      onFocus: () => setFocused(field),
      onBlur: () => setFocused(null),
    };
  }

  function ErrorMsg({ field }: { field: keyof FormData }) {
    if (!errors[field]) return null;
    return <div style={{ fontSize: 11, color: '#0F2A44', marginTop: 3 }}>{errors[field]}</div>;
  }

  return (
    <>
      <div onClick={() => { if (!saving) onClose(); }} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', zIndex: 50 }} />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? 'Edit Employee' : 'Add New Employee'}
        style={{
          position: 'fixed', top: 0, right: 0, bottom: 0,
          width: 680, background: '#FFFFFF', zIndex: 51,
          display: 'flex', flexDirection: 'column',
          boxShadow: '-8px 0 32px rgba(0,0,0,0.12)',
          fontFamily: 'inherit',
        }}
      >
        {/* Header */}
        <div style={{ padding: '18px 24px', borderBottom: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#FFFFFF' }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700, color: '#0F172A' }}>{isEdit ? 'Edit Employee' : 'Add New Employee'}</div>
            <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>{isEdit ? `Update details for ${employee?.name}` : 'Fill in employee details below'}</div>
          </div>
          <button
            aria-label="Close"
            disabled={saving}
            onClick={onClose}
            onMouseEnter={() => setHoveredBtn('close')}
            onMouseLeave={() => setHoveredBtn(null)}
            style={{ width: 34, height: 34, border: '1px solid #E2E8F0', borderRadius: 7, background: hoveredBtn === 'close' ? '#F6F8FA' : '#FFFFFF', fontSize: 18, cursor: saving ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748B' }}
          >
            ×
          </button>
        </div>

        {/* Form Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 28 }}>
          {errors.form && (
            <div style={{ padding: '10px 14px', borderRadius: 8, background: '#F1F5F9', border: '1px solid #CBD5E1', color: '#0F2A44', fontSize: 13 }}>
              {errors.form}
            </div>
          )}

          <div>
            <SectionHeader title="Personal Information" icon="" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <Field label="Full Name" required>
                <input {...inputProps('name')} placeholder="e.g. Rajesh Kumar Sharma" style={inputStyle(focused === 'name')} />
                <ErrorMsg field="name" />
              </Field>
              <Field label="Designation" required>
                <input {...inputProps('designation')} placeholder="e.g. Sales Executive" style={inputStyle(focused === 'designation')} />
                <ErrorMsg field="designation" />
              </Field>
              <Field label="Department" required>
                <select
                  value={form.department}
                  onChange={e => set('department', e.target.value)}
                  onFocus={() => setFocused('department')}
                  onBlur={() => setFocused(null)}
                  style={{ ...inputStyle(focused === 'department'), cursor: 'pointer' }}
                >
                  <option value="">Select Department</option>
                  {Object.entries(DEPT_CONFIG).map(([k, v]) => (
                    <option key={k} value={k}>{v.icon} {v.label}</option>
                  ))}
                </select>
                <ErrorMsg field="department" />
              </Field>
              <Field label="Date of Joining" required>
                <input type="date" {...inputProps('doj')} style={inputStyle(focused === 'doj')} />
                <ErrorMsg field="doj" />
              </Field>
              <Field label="Phone" required>
                <input {...inputProps('phone')} placeholder="10-digit mobile number" maxLength={10} style={inputStyle(focused === 'phone')} />
                <ErrorMsg field="phone" />
              </Field>
              <Field label="Email">
                <input type="email" {...inputProps('email')} placeholder="employee@company.in" style={inputStyle(focused === 'email')} />
                <ErrorMsg field="email" />
              </Field>
              <div style={{ gridColumn: 'span 2' }}>
                <Field label="Address">
                  <textarea {...inputProps('address')} placeholder="Full residential address" rows={2} style={textareaStyle(focused === 'address')} />
                </Field>
              </div>
            </div>
          </div>

          <div>
            <SectionHeader title="Employment Details" icon="" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <Field label="Status">
                <select
                  value={form.status}
                  onChange={e => set('status', e.target.value)}
                  onFocus={() => setFocused('status')}
                  onBlur={() => setFocused(null)}
                  style={{ ...inputStyle(focused === 'status'), cursor: 'pointer' }}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="on_leave">On Leave</option>
                </select>
              </Field>
              <Field label="Monthly Salary (₹)" required>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#64748B', fontSize: 13 }}>₹</span>
                  <input type="number" min="0" {...inputProps('salary')} placeholder="e.g. 25000" style={{ ...inputStyle(focused === 'salary'), paddingLeft: 24 }} />
                </div>
                <ErrorMsg field="salary" />
              </Field>
            </div>
          </div>

          <div>
            <SectionHeader title="Tax & Bank Details" icon="" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <Field label="PAN Number">
                <input
                  {...inputProps('pan')}
                  placeholder="e.g. ABCDE1234F"
                  style={{ ...inputStyle(focused === 'pan'), textTransform: 'uppercase' }}
                  onChange={e => set('pan', e.target.value.toUpperCase())}
                />
                <ErrorMsg field="pan" />
              </Field>
              <Field label="Bank Name">
                <input {...inputProps('bankName')} placeholder="e.g. HDFC Bank" style={inputStyle(focused === 'bankName')} />
              </Field>
              <Field label="Account Number">
                <input {...inputProps('bankAccount')} placeholder="Bank account number" style={inputStyle(focused === 'bankAccount')} />
              </Field>
              <Field label="IFSC Code">
                <input
                  {...inputProps('bankIFSC')}
                  placeholder="e.g. HDFC0001234"
                  style={{ ...inputStyle(focused === 'bankIFSC'), textTransform: 'uppercase' }}
                  onChange={e => set('bankIFSC', e.target.value.toUpperCase())}
                />
                <ErrorMsg field="bankIFSC" />
              </Field>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: '16px 24px', borderTop: '1px solid #E2E8F0', background: '#FFFFFF', display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
          <button
            disabled={saving}
            onClick={onClose}
            onMouseEnter={() => setHoveredBtn('cancel')}
            onMouseLeave={() => setHoveredBtn(null)}
            style={{
              padding: '9px 22px',
              border: '1px solid #E2E8F0',
              borderRadius: 8,
              background: hoveredBtn === 'cancel' ? '#F6F8FA' : '#FFFFFF',
              color: '#334155',
              fontSize: 14,
              fontWeight: 500,
              cursor: saving ? 'not-allowed' : 'pointer',
              transition: 'background 0.15s',
            }}
          >
            Cancel
          </button>
          <button
            disabled={saving}
            onClick={handleSave}
            onMouseEnter={() => setHoveredBtn('save')}
            onMouseLeave={() => setHoveredBtn(null)}
            style={{
              padding: '9px 28px',
              border: 'none',
              borderRadius: 8,
              background: saving ? '#BDD4EE' : hoveredBtn === 'save' ? '#0A1E31' : '#0F2A44',
              color: '#FFFFFF',
              fontSize: 14,
              fontWeight: 600,
              cursor: saving ? 'not-allowed' : 'pointer',
              transition: 'background 0.15s',
            }}
          >
            {saving ? 'Saving…' : isEdit ? 'Update Employee' : 'Save Employee'}
          </button>
        </div>
      </div>
    </>
  );
}

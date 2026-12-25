import { useCallback, useEffect, useState } from 'react';
import type { Employee, EmployeeStatus } from '../../types/employees';
import { employeeService, type CreateEmployeeInput } from '../../services/employeeService';
import { getLicenseAccessPolicy } from '../../persistence/database';
import EmployeeList from './EmployeeList';
import EmployeeDetailDrawer from './EmployeeDetailDrawer';
import AddEmployeeDrawer from './AddEmployeeDrawer';

interface EmployeesPageProps {
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  onDataChanged?: () => void;
}

export default function EmployeesPage({ onAction, onDataChanged }: EmployeesPageProps) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewEmployee, setViewEmployee] = useState<Employee | null>(null);
  const [editEmployee, setEditEmployee] = useState<Employee | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const list = await employeeService.listEmployees();
      setEmployees(list);
      setViewEmployee(prev => (prev ? list.find(e => e.id === prev.id) ?? null : null));
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Failed to load employees.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onAction]);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  const checkWriteAllowed = async () => {
    try {
      const policy = await getLicenseAccessPolicy();
      if (policy.isLimitedAccess) {
        onAction('Read-only mode: activate or renew license to modify employee records.', 'warning');
        return false;
      }
      return true;
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Unable to verify license status.', 'error');
      return false;
    }
  };

  const handleSaveEmployee = async (data: CreateEmployeeInput, existingId?: string) => {
    if (!(await checkWriteAllowed())) return;
    if (existingId) {
      const updated = await employeeService.updateEmployee(existingId, data);
      onAction(`Employee "${updated.name}" updated successfully.`, 'success');
    } else {
      const created = await employeeService.createEmployee(data);
      onAction(`Employee "${created.name}" added successfully.`, 'success');
    }
    setShowAdd(false);
    setEditEmployee(null);
    await loadEmployees();
    onDataChanged?.();
  };

  const handleUpdateEmployee = async (id: string, changes: { attendanceDays?: number; leavesTaken?: number; status?: EmployeeStatus }) => {
    if (!(await checkWriteAllowed())) return;
    const updated = await employeeService.updateEmployee(id, changes);
    onAction(`Updated ${updated.name}.`, 'success');
    await loadEmployees();
    onDataChanged?.();
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', fontFamily: 'inherit', position: 'relative' }}>
      <EmployeeList
        employees={employees}
        loading={loading}
        onView={(emp) => setViewEmployee(emp)}
        onEdit={async (emp) => {
          if (await checkWriteAllowed()) setEditEmployee(emp);
        }}
        onAddNew={async () => {
          if (await checkWriteAllowed()) setShowAdd(true);
        }}
      />

      {viewEmployee && (
        <EmployeeDetailDrawer
          employee={viewEmployee}
          onClose={() => setViewEmployee(null)}
          onEdit={async () => {
            if (await checkWriteAllowed()) {
              setEditEmployee(viewEmployee);
              setViewEmployee(null);
            }
          }}
          onUpdate={handleUpdateEmployee}
          onAction={onAction}
        />
      )}

      {(showAdd || editEmployee) && (
        <AddEmployeeDrawer
          employee={editEmployee}
          onClose={() => { setShowAdd(false); setEditEmployee(null); }}
          onSave={(data) => handleSaveEmployee(data, editEmployee?.id)}
        />
      )}
    </div>
  );
}

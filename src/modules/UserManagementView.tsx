import React, { useState } from 'react';
import { Shield } from 'lucide-react';
import type { TmsDataState, UserAccount, UserRole } from '../types/tms';
import { ALL_ROLES } from '../utils/rbac';
import { updateUserRoleAndStatus } from '../services/tmsService';
import { StatusLabel } from '../components/UiPrimitives';

interface UserManagementViewProps {
  data: TmsDataState;
  currentUser: UserAccount;
  onRefresh: () => Promise<void>;
}

export const UserManagementView: React.FC<UserManagementViewProps> = ({
  data,
  currentUser,
  onRefresh,
}) => {
  const [editing, setEditing] = useState<UserAccount | null>(null);
  const [role, setRole] = useState<UserRole>('Tyre Mechanic');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [department, setDepartment] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await updateUserRoleAndStatus(editing, role, status, department, currentUser);
      await onRefresh();
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center gap-2 mb-3">
          <Shield className="w-4 h-4 text-emerald-700" />
          <h3 className="text-sm font-semibold text-slate-900">Role-Based Access Matrix</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-600">
          <div className="border border-slate-200 rounded-md p-3">
            <div className="font-semibold text-slate-900">Super Admin</div>
            <p>Full system control, user role assignment, master data, approvals, exports.</p>
          </div>
          <div className="border border-slate-200 rounded-md p-3">
            <div className="font-semibold text-slate-900">Tyre Engineer / Tyre Admin</div>
            <p>Fleet population, vessel swaps, Remove & Install, repair/scrap approvals.</p>
          </div>
          <div className="border border-slate-200 rounded-md p-3">
            <div className="font-semibold text-slate-900">Tyre Mechanic / Warehouse / Management</div>
            <p>Scoped to field swaps & inspections, receiving & stock, or read-only reports.</p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Registered System Users ({data.users.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Display Name</th>
                <th className="text-left font-medium px-4 py-2.5">Email</th>
                <th className="text-left font-medium px-4 py-2.5">Department</th>
                <th className="text-left font-medium px-4 py-2.5">Role</th>
                <th className="text-left font-medium px-4 py-2.5">Status</th>
                <th className="text-right font-medium px-4 py-2.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.users.map((u) => (
                <tr key={u.uid} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-slate-900">{u.displayName}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">{u.email}</td>
                  <td className="px-4 py-2.5 text-slate-600">{u.department || '-'}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{u.role}</td>
                  <td className="px-4 py-2.5">
                    <StatusLabel status={u.status} />
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(u);
                        setRole(u.role);
                        setStatus(u.status);
                        setDepartment(u.department || '');
                      }}
                      className="text-emerald-700 hover:text-emerald-800 font-medium"
                    >
                      Edit Role
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Assign Role — {editing.email}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Department</label>
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Access'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

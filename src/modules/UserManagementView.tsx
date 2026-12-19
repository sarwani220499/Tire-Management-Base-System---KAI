import React, { useMemo, useState } from 'react';
import { Pencil, Shield, Trash2, UserPlus } from 'lucide-react';
import type { AuthorizedEmail, TmsDataState, UserAccount, UserRole } from '../types/tms';
import {
  ALL_ROLES,
  BOOTSTRAP_ADMIN_EMAIL,
  normalizeEmail,
  ROLE_META,
} from '../utils/rbac';
import {
  deleteAuthorizedEmail,
  saveAuthorizedEmail,
  updateUserRoleAndStatus,
} from '../services/tmsService';
import { SearchInput, StatusLabel } from '../components/UiPrimitives';

interface UserManagementViewProps {
  data: TmsDataState;
  currentUser: UserAccount;
  onRefresh: () => Promise<void>;
}

const MATRIX_ROLES: UserRole[] = [
  'Super Admin',
  'Tyre Engineer',
  'Tyre Admin',
  'Tyre Mechanic',
  'Section Head',
  'Group Leader',
];

const SELECTABLE_ROLES: UserRole[] = [
  'Tyre Engineer',
  'Tyre Admin',
  'Tyre Mechanic',
  'Section Head',
  'Group Leader',
  'Super Admin',
  'Warehouse',
  'Management',
];

export const UserManagementView: React.FC<UserManagementViewProps> = ({
  data,
  currentUser,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionMessage, setActionMessage] = useState('');

  // Modal: Edit already logged-in user
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [userRole, setUserRole] = useState<UserRole>('Tyre Mechanic');
  const [userStatus, setUserStatus] = useState<'Active' | 'Inactive'>('Active');
  const [userDept, setUserDept] = useState('');

  // Modal: Add / Edit authorized email allowlist entry
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [editingInvite, setEditingInvite] = useState<AuthorizedEmail | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteDept, setInviteDept] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('Tyre Mechanic');
  const [inviteStatus, setInviteStatus] = useState<'Active' | 'Inactive'>('Active');
  const [inviteNotes, setInviteNotes] = useState('');

  // Delete confirmation modal
  const [deletingInvite, setDeletingInvite] = useState<AuthorizedEmail | null>(null);

  const [saving, setSaving] = useState(false);

  const loggedInByEmail = useMemo(() => {
    const map = new Map<string, UserAccount>();
    data.users.forEach((u) => map.set(normalizeEmail(u.email), u));
    return map;
  }, [data.users]);

  const filteredInvites = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...data.authorizedEmails]
      .sort((a, b) => a.email.localeCompare(b.email))
      .filter((item) => {
        if (!q) return true;
        return (
          item.email.toLowerCase().includes(q) ||
          item.displayName.toLowerCase().includes(q) ||
          item.role.toLowerCase().includes(q) ||
          (item.department || '').toLowerCase().includes(q)
        );
      });
  }, [data.authorizedEmails, search]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...data.users]
      .sort((a, b) => a.email.localeCompare(b.email))
      .filter((u) => {
        if (!q) return true;
        return (
          u.email.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q) ||
          u.role.toLowerCase().includes(q) ||
          (u.department || '').toLowerCase().includes(q)
        );
      });
  }, [data.users, search]);

  const openAddInvite = () => {
    setActionError('');
    setActionMessage('');
    setEditingInvite(null);
    setInviteEmail('');
    setInviteName('');
    setInviteDept('Tyre Operations');
    setInviteRole('Tyre Mechanic');
    setInviteStatus('Active');
    setInviteNotes('');
    setInviteModalOpen(true);
  };

  const openEditInvite = (item: AuthorizedEmail) => {
    setActionError('');
    setActionMessage('');
    setEditingInvite(item);
    setInviteEmail(item.email);
    setInviteName(item.displayName);
    setInviteDept(item.department || '');
    setInviteRole(item.role);
    setInviteStatus(item.status);
    setInviteNotes(item.notes || '');
    setInviteModalOpen(true);
  };

  const handleSaveInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setActionError('');
    setActionMessage('');
    try {
      const normalized = normalizeEmail(inviteEmail);
      if (normalized === normalizeEmail(BOOTSTRAP_ADMIN_EMAIL) && inviteStatus !== 'Active') {
        throw new Error('Akun Super Admin utama tidak boleh dinonaktifkan.');
      }
      await saveAuthorizedEmail(
        {
          email: normalized,
          displayName: inviteName,
          role: inviteRole,
          status: inviteStatus,
          department: inviteDept,
          notes: inviteNotes,
          createdAt: editingInvite?.createdAt,
        },
        data.users,
        currentUser,
        Boolean(editingInvite),
      );
      await onRefresh();
      setInviteModalOpen(false);
      setActionMessage(
        editingInvite
          ? `Akun ${normalized} berhasil diperbarui.`
          : `Akun ${normalized} berhasil ditambahkan dan sudah bisa login dengan Google.`,
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menyimpan akun email.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleInviteStatus = async (item: AuthorizedEmail) => {
    setSaving(true);
    setActionError('');
    setActionMessage('');
    const nextStatus = item.status === 'Active' ? 'Inactive' : 'Active';
    try {
      if (
        normalizeEmail(item.email) === normalizeEmail(BOOTSTRAP_ADMIN_EMAIL) &&
        nextStatus === 'Inactive'
      ) {
        throw new Error('Akun Super Admin utama tidak boleh dinonaktifkan.');
      }
      await saveAuthorizedEmail(
        {
          email: item.email,
          displayName: item.displayName,
          role: item.role,
          status: nextStatus,
          department: item.department,
          notes: item.notes,
          createdAt: item.createdAt,
        },
        data.users,
        currentUser,
        true,
      );
      await onRefresh();
      setActionMessage(
        `Status ${item.email} diubah menjadi ${nextStatus === 'Active' ? 'Active' : 'Inactive'}.`,
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memperbarui status akun.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteInvite = async () => {
    if (!deletingInvite) return;
    setSaving(true);
    setActionError('');
    setActionMessage('');
    try {
      await deleteAuthorizedEmail(deletingInvite, data.users, currentUser);
      await onRefresh();
      setActionMessage(
        `Akses email ${deletingInvite.email} telah dihapus${
          loggedInByEmail.has(normalizeEmail(deletingInvite.email))
            ? ' dan akun terkait dinonaktifkan.'
            : '.'
        }`,
      );
      setDeletingInvite(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menghapus akun email.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSaving(true);
    setActionError('');
    setActionMessage('');
    try {
      if (
        normalizeEmail(editingUser.email) === normalizeEmail(BOOTSTRAP_ADMIN_EMAIL) &&
        (userRole !== 'Super Admin' || userStatus !== 'Active')
      ) {
        throw new Error('Akun Super Admin utama harus tetap Super Admin dan Active.');
      }
      await updateUserRoleAndStatus(editingUser, userRole, userStatus, userDept, currentUser);
      await onRefresh();
      setActionMessage(`Role & status ${editingUser.email} berhasil diperbarui.`);
      setEditingUser(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memperbarui role pengguna.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 font-display">
            Manajemen Akun Email &amp; Hak Akses Role
          </h2>
          <p className="text-xs text-slate-500">
            Hanya email yang didaftarkan oleh Super Admin yang dapat login ke web app (kecuali Super Admin utama).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-60">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Cari email, nama, role..."
            />
          </div>
          <button
            type="button"
            onClick={openAddInvite}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add Akun Email
          </button>
        </div>
      </div>

      {actionError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-2.5 rounded-lg text-xs">
          {actionError}
        </div>
      )}
      {actionMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-lg text-xs">
          {actionMessage}
        </div>
      )}

      {/* Role Access Matrix */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center gap-2 mb-3">
          <Shield className="w-4 h-4 text-emerald-700" />
          <h3 className="text-sm font-semibold text-slate-900">Matriks Hak Akses Role</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 text-xs text-slate-600">
          {MATRIX_ROLES.map((r) => (
            <div key={r} className="border border-slate-200 rounded-md p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{ROLE_META[r].label}</span>
                <span className="text-[11px] font-medium text-slate-500">
                  {ROLE_META[r].accessBadge}
                </span>
              </div>
              <p className="leading-relaxed">{ROLE_META[r].description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Pre-registered Authorized Emails */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Daftar Akun Email Diizinkan ({filteredInvites.length})
            </h3>
            <p className="text-[11px] text-slate-500">
              Tambahkan email Google rekan/tim di sini sebelum mereka login pertama kali.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Email</th>
                <th className="text-left font-medium px-4 py-2.5">Nama</th>
                <th className="text-left font-medium px-4 py-2.5">Departemen</th>
                <th className="text-left font-medium px-4 py-2.5">Role</th>
                <th className="text-left font-medium px-4 py-2.5">Status Akun</th>
                <th className="text-left font-medium px-4 py-2.5">Status Login</th>
                <th className="text-right font-medium px-4 py-2.5">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInvites.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Belum ada email yang didaftarkan. Klik &ldquo;Add Akun Email&rdquo; untuk memberi akses login ke tim Anda.
                  </td>
                </tr>
              ) : (
                filteredInvites.map((item) => {
                  const hasLoggedIn = loggedInByEmail.has(normalizeEmail(item.email));
                  const isMainAdmin =
                    normalizeEmail(item.email) === normalizeEmail(BOOTSTRAP_ADMIN_EMAIL);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-slate-900">{item.email}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {item.displayName}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{item.department || '-'}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {ROLE_META[item.role]?.label || item.role}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusLabel status={item.status} />
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {hasLoggedIn ? 'Sudah Login' : 'Menunggu Login Pertama'}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => openEditInvite(item)}
                          className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-medium"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                        {!isMainAdmin && (
                          <>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleToggleInviteStatus(item)}
                              className="text-slate-600 hover:text-slate-900 font-medium"
                            >
                              {item.status === 'Active' ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingInvite(item)}
                              className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-medium"
                            >
                              <Trash2 className="w-3 h-3" />
                              Hapus
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Already Logged-in Users */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Pengguna Terdaftar / Sudah Login ({filteredUsers.length})
          </h3>
          <p className="text-[11px] text-slate-500">
            Mengubah role atau status di sini langsung berlaku pada sesi berikutnya dan menyinkronkan daftar email diizinkan.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Nama</th>
                <th className="text-left font-medium px-4 py-2.5">Email</th>
                <th className="text-left font-medium px-4 py-2.5">Departemen</th>
                <th className="text-left font-medium px-4 py-2.5">Role</th>
                <th className="text-left font-medium px-4 py-2.5">Status</th>
                <th className="text-right font-medium px-4 py-2.5">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Belum ada pengguna yang cocok dengan pencarian.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isMainAdmin =
                    normalizeEmail(u.email) === normalizeEmail(BOOTSTRAP_ADMIN_EMAIL);
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium text-slate-900">{u.displayName}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-600">{u.email}</td>
                      <td className="px-4 py-2.5 text-slate-600">{u.department || '-'}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {ROLE_META[u.role]?.label || u.role}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusLabel status={u.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {isMainAdmin ? (
                          <span className="text-[11px] text-slate-400">Admin Utama</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUser(u);
                              setUserRole(u.role);
                              setUserStatus(u.status);
                              setUserDept(u.department || '');
                            }}
                            className="text-emerald-700 hover:text-emerald-800 font-medium"
                          >
                            Edit Role
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Authorized Email Modal */}
      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveInvite}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {editingInvite ? `Edit Akun Email — ${editingInvite.email}` : 'Add Akun Email Baru'}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Hanya Super Admin yang dapat menambahkan email dan menentukan batas role aksesnya.
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Email Google <span className="text-rose-600">*</span>
                </label>
                <input
                  required
                  type="email"
                  disabled={Boolean(editingInvite)}
                  placeholder="nama@gmail.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nama Lengkap <span className="text-rose-600">*</span>
                </label>
                <input
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Nama pengguna"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Role Akses <span className="text-rose-600">*</span>
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {SELECTABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label} ({ROLE_META[r].accessBadge})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  {ROLE_META[inviteRole].description}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
                  <select
                    value={inviteStatus}
                    onChange={(e) => setInviteStatus(e.target.value as 'Active' | 'Inactive')}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Departemen
                  </label>
                  <input
                    value={inviteDept}
                    onChange={(e) => setInviteDept(e.target.value)}
                    placeholder="Tyre Operations"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  value={inviteNotes}
                  onChange={(e) => setInviteNotes(e.target.value)}
                  placeholder="Misal: Shift 1, Crew A"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : editingInvite ? 'Simpan Perubahan' : 'Tambahkan Akun'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Existing User Role Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveUser}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Ubah Role — {editingUser.email}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Role</label>
                <select
                  value={userRole}
                  onChange={(e) => setUserRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label} ({ROLE_META[r].accessBadge})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  {ROLE_META[userRole].description}
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
                <select
                  value={userStatus}
                  onChange={(e) => setUserStatus(e.target.value as 'Active' | 'Inactive')}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Departemen</label>
                <input
                  value={userDept}
                  onChange={(e) => setUserDept(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan Akses'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Authorized Email Modal */}
      {deletingInvite && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">Hapus Akses Email?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Email <span className="font-mono font-semibold">{deletingInvite.email}</span> akan
              dihapus dari daftar akun yang diizinkan
              {loggedInByEmail.has(normalizeEmail(deletingInvite.email))
                ? ' dan akun yang sudah login akan otomatis dinonaktifkan.'
                : '.'}
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeletingInvite(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDeleteInvite}
                className="px-4 py-2 text-xs font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50"
              >
                {saving ? 'Menghapus...' : 'Ya, Hapus Akses'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

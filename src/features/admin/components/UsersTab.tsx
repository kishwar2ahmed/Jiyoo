import { useState, useEffect, useCallback } from 'react';
import { AuthUser } from '../../../types';
import { Search, Trash2, RefreshCw, Users, Shield } from 'lucide-react';
import { useToast } from '../../core/contexts/ToastContext';
import { useConfirm } from '../../core/contexts/ConfirmContext';
import { getAdminAuthHeaders } from '../../../utils/adminAuth';
import { fetchJsonWithProxyRetry } from '../../../utils/apiFetch';

export function UsersTab() {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const normalizeDisplayRole = (role?: string) => (role === 'admin' ? 'admin' : 'user');

  const loadUsers = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const headers = await getAdminAuthHeaders();
      const { res, data } = await fetchJsonWithProxyRetry('/api/admin/users', { headers });
      if (res.ok && data?.success && Array.isArray(data.users)) {
        setUsers(data.users);
      }
    } catch (err) {
      console.error('Error loading users:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadUsers(false);
  }, [loadUsers]);

  const updateRole = async (id: string, newRole: string) => {
    try {
      const headers = await getAdminAuthHeaders(true);
      const { res, data } = await fetchJsonWithProxyRetry(`/api/admin/users/${id}/role`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ role: newRole }),
      });
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to update role');
      }
      const normalized = normalizeDisplayRole(data.role || newRole);
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role: normalized } : u)));
      showToast(`User role updated to ${normalized}.`, 'success');
    } catch (err: any) {
      console.error('Error updating role', err);
      showToast(err.message || 'Failed to update role', 'error');
    }
  };

  const removeUser = async (userToRemove: AuthUser) => {
    if (
      !(await confirm({
        title: 'Remove user?',
        message: `Are you sure you want to remove user ${userToRemove.name || userToRemove.email}? This action cannot be undone.`,
        danger: true,
        confirmLabel: 'Remove',
      }))
    ) {
      return;
    }
    try {
      const headers = await getAdminAuthHeaders(true);
      const { res, data } = await fetchJsonWithProxyRetry(`/api/admin/users/${userToRemove.id}/delete`, {
        method: 'POST',
        headers,
      });
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to remove user');
      }
      setUsers((prev) => prev.filter((u) => u.id !== userToRemove.id));
      showToast(`User ${userToRemove.name || userToRemove.email} removed.`, 'success');
    } catch (err: any) {
      console.error('Error removing user', err);
      showToast(err.message || 'Failed to remove user', 'error');
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      String(u.id || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">
            Customers &amp; Roles
          </h2>
          <p className="text-stone-500 text-sm mt-0.5">
            {users.length} registered account{users.length === 1 ? '' : 's'} · manage permissions or revoke access.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadUsers(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
        <div className="p-4 border-b border-stone-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
            <input
              type="text"
              placeholder="Search by name, email, or user ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl outline-none focus:border-emerald-700 focus:bg-white text-sm transition-colors"
            />
          </div>
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="text-xs font-medium text-stone-500 hover:text-stone-900 cursor-pointer self-end sm:self-auto"
            >
              Clear search
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 bg-stone-100/80 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <Users className="w-9 h-9 text-stone-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-stone-800">No matching accounts</p>
            <p className="text-xs text-stone-500 mt-1">
              {searchTerm
                ? `No user matches "${searchTerm}".`
                : 'Customer accounts will appear here after registration.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider bg-stone-50/80 border-b border-stone-100">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredUsers.map((u) => {
                  const isAdmin = normalizeDisplayRole(u.role) === 'admin';
                  return (
                    <tr key={u.id} className="hover:bg-stone-50/70 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {u.picture ? (
                            <img
                              src={u.picture}
                              alt={u.name}
                              className="w-9 h-9 rounded-full border border-stone-200 shrink-0 object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-stone-900 text-white flex items-center justify-center text-xs font-semibold shrink-0">
                              {(u.name || u.email || 'U').slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <span className="font-medium text-stone-900 block truncate">
                              {u.name || 'Unnamed User'}
                            </span>
                            <span className="text-[11px] text-stone-400 font-mono">
                              {String(u.id).slice(0, 12)}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-stone-600 font-mono text-xs">{u.email}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold capitalize ${
                            isAdmin ? 'text-emerald-700' : 'text-stone-600'
                          }`}
                        >
                          {isAdmin && <Shield className="w-3.5 h-3.5 shrink-0" />}
                          {normalizeDisplayRole(u.role)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <select
                            aria-label={`Change role for ${u.name || u.email}`}
                            value={normalizeDisplayRole(u.role)}
                            onChange={async (e) => {
                              const newRole = e.target.value;
                              if (newRole === 'admin') {
                                if (
                                  await confirm({
                                    title: 'Promote to admin?',
                                    message: `Promote ${u.name || u.email} to Admin?`,
                                    danger: false,
                                    confirmLabel: 'Promote',
                                  })
                                ) {
                                  updateRole(u.id, newRole);
                                }
                              } else {
                                updateRole(u.id, newRole);
                              }
                            }}
                            className="bg-stone-50 border border-stone-200 text-stone-800 text-xs font-medium rounded-lg focus:border-emerald-700 px-2.5 py-2 cursor-pointer"
                          >
                            <option value="user">User</option>
                            <option value="admin">Admin</option>
                          </select>

                          <button
                            type="button"
                            onClick={() => removeUser(u)}
                            title="Remove User"
                            aria-label={`Remove ${u.name || u.email}`}
                            className="w-9 h-9 inline-flex items-center justify-center text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

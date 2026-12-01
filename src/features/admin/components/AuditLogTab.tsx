import { useState, useEffect, useCallback } from 'react';
import { AuditLogEntry } from '../../../services/auditService';
import {
  Search,
  Filter,
  UserCheck,
  Settings,
  AlertTriangle,
  CreditCard,
  Users,
  ShoppingCart,
  Lock,
  Trash2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { format } from 'date-fns';
import { getAdminAuthHeaders } from '../../../utils/adminAuth';
import { fetchJsonWithProxyRetry } from '../../../utils/apiFetch';
import { useConfirm } from '../../core/contexts/ConfirmContext';
import { useToast } from '../../core/contexts/ToastContext';

export function AuditLogTab() {
  const confirm = useConfirm();
  const { showToast } = useToast();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const loadLogs = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const headers = await getAdminAuthHeaders();
      const { res, data } = await fetchJsonWithProxyRetry('/api/admin/audit-logs', { headers });
      if (res.ok && data?.success && Array.isArray(data.logs)) {
        setLogs(data.logs);
      }
    } catch (err) {
      console.warn('Error fetching audit logs:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadLogs(false);
    const timer = window.setInterval(() => loadLogs(false), 15000);
    return () => window.clearInterval(timer);
  }, [loadLogs]);

  const handleDeleteLog = async (logId?: string) => {
    if (!logId) return;
    const ok = await confirm({
      title: 'Delete History Entry?',
      message: 'This will permanently remove this activity history entry from the Admin Panel.',
      danger: true,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    setDeletingId(logId);
    try {
      const headers = await getAdminAuthHeaders();
      const { res, data } = await fetchJsonWithProxyRetry(`/api/admin/audit-logs/${encodeURIComponent(logId)}`, {
        method: 'DELETE',
        headers,
      });
      if (!res.ok || !data?.success) {
        showToast(data?.error || 'Could not delete history entry.', 'error');
        return;
      }
      setLogs((prev) => prev.filter((item) => item.id !== logId));
      showToast('History entry deleted.', 'success');
    } catch {
      showToast('Failed to delete history entry.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearAllHistory = async () => {
    if (logs.length === 0) return;
    const ok = await confirm({
      title: 'Clear All Activity History?',
      message: `This will permanently delete all ${logs.length} activity log records from the Admin Panel.`,
      danger: true,
      confirmLabel: 'Clear All History',
    });
    if (!ok) return;
    setClearingAll(true);
    try {
      const headers = await getAdminAuthHeaders();
      const { res, data } = await fetchJsonWithProxyRetry('/api/admin/audit-logs', {
        method: 'DELETE',
        headers,
      });
      if (!res.ok || !data?.success) {
        showToast(data?.error || 'Could not clear history.', 'error');
        return;
      }
      setLogs([]);
      showToast('All activity history cleared.', 'success');
    } catch {
      showToast('Failed to clear history.', 'error');
    } finally {
      setClearingAll(false);
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'USERS':
        return <Users className="w-3.5 h-3.5 text-stone-600" />;
      case 'SETTINGS':
        return <Settings className="w-3.5 h-3.5 text-sky-700" />;
      case 'BILLING':
        return <CreditCard className="w-3.5 h-3.5 text-emerald-700" />;
      case 'ORDERS':
        return <ShoppingCart className="w-3.5 h-3.5 text-amber-700" />;
      case 'DANGER_ZONE':
        return <AlertTriangle className="w-3.5 h-3.5 text-red-600" />;
      default:
        return <UserCheck className="w-3.5 h-3.5 text-stone-500" />;
    }
  };

  const filteredLogs = logs.filter((log) => {
    const matchesCategory = filterCategory === 'ALL' || log.category === filterCategory;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      String(log.action || '').toLowerCase().includes(q) ||
      String(log.actor || '').toLowerCase().includes(q) ||
      String(log.details || '').toLowerCase().includes(q) ||
      (log.orderId && String(log.orderId).toLowerCase().includes(q)) ||
      (log.eventType && String(log.eventType).toLowerCase().includes(q)) ||
      (log.integrityHash && String(log.integrityHash).toLowerCase().includes(q));
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">
            Activity &amp; Audit History
          </h2>
          <p className="text-stone-500 text-sm mt-0.5">
            {logs.length} recorded event{logs.length === 1 ? '' : 's'} across orders, billing, and store changes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadLogs(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            disabled={clearingAll || logs.length === 0}
            onClick={handleClearAllHistory}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {clearingAll ? 'Clearing...' : 'Clear All History'}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
        {/* Filters */}
        <div className="p-4 border-b border-stone-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:w-80">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
            <input
              type="text"
              placeholder="Search by Order ID, actor, action, hash..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl outline-none focus:border-emerald-700 focus:bg-white text-sm transition-colors"
            />
          </div>

          <div className="flex items-center gap-1.5 w-full lg:w-auto overflow-x-auto pb-0.5 scrollbar-hide">
            <Filter className="w-3.5 h-3.5 text-stone-400 shrink-0 mr-1" />
            {['ALL', 'ORDERS', 'BILLING', 'USERS', 'SETTINGS', 'DELIVERY', 'SYSTEM'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold uppercase tracking-wider transition-colors shrink-0 cursor-pointer ${
                  filterCategory === cat
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {cat.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="p-5 space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 bg-stone-100/80 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <ShieldAlert className="w-9 h-9 text-stone-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-stone-800">No history entries found</p>
            <p className="text-xs text-stone-500 mt-1">
              {searchQuery || filterCategory !== 'ALL'
                ? 'Try clearing your search or category filter.'
                : 'New order updates and admin actions will be logged here automatically.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider bg-stone-50/80 border-b border-stone-100">
                <tr>
                  <th className="px-5 py-3">Event</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Actor</th>
                  <th className="px-5 py-3">Details</th>
                  <th className="px-5 py-3">Hash</th>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredLogs.map((log, index) => {
                  let formattedTime = 'Just now';
                  if (log.createdAt?.seconds) {
                    formattedTime = format(new Date(log.createdAt.seconds * 1000), 'MMM dd, yyyy · HH:mm:ss');
                  } else if (typeof log.createdAt === 'string') {
                    const parsed = new Date(log.createdAt);
                    if (!isNaN(parsed.getTime())) {
                      formattedTime = format(parsed, 'MMM dd, yyyy · HH:mm:ss');
                    }
                  }

                  return (
                    <tr key={log.id || index} className="hover:bg-stone-50/70 transition-colors">
                      <td className="px-5 py-3.5 font-semibold text-stone-900 font-mono text-xs">
                        <div>{log.eventType || log.action}</div>
                        {log.orderId && (
                          <div className="mt-0.5 text-[11px] text-amber-700 font-mono">
                            Order {log.orderId}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-700">
                          {getCategoryIcon(log.category)}
                          <span>{log.category}</span>
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-stone-700 font-medium text-xs">
                        <div>{log.actor}</div>
                        {log.actorRole && (
                          <span className="text-[10px] uppercase font-mono text-stone-400">
                            {log.actorRole}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-stone-600 text-xs max-w-md">
                        <div className="line-clamp-2">{log.details}</div>
                        {(log.previousStatus || log.newStatus) && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-stone-400">
                            <span>
                              {log.previousStatus || 'NONE'} → {log.newStatus || 'N/A'}
                            </span>
                            {(log.previousPaymentStatus || log.newPaymentStatus) && (
                              <span>
                                · Pay: {log.previousPaymentStatus || 'NONE'} → {log.newPaymentStatus || 'N/A'}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-[11px] text-emerald-700">
                        {log.integrityHash ? (
                          <span
                            className="inline-flex items-center gap-1"
                            title={`SHA-256: ${log.integrityHash}\nPrev: ${log.previousHash || 'GENESIS'}`}
                          >
                            <Lock className="w-3 h-3 shrink-0" />
                            {log.integrityHash.slice(0, 8)}
                          </span>
                        ) : (
                          <span className="text-stone-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-stone-500 font-mono text-[11px] tabular-nums whitespace-nowrap">
                        {formattedTime}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {log.id && (
                          <button
                            type="button"
                            disabled={deletingId === log.id}
                            onClick={() => handleDeleteLog(log.id)}
                            title="Delete this history entry"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 transition-colors disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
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

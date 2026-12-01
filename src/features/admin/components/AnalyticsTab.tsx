import { useState, useEffect, useCallback, useMemo } from 'react';
import { Order } from '../../../types';
import { format, subDays, isSameDay } from 'date-fns';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { FileSpreadsheet, FileCode, RefreshCw, TrendingUp, ShoppingBag, IndianRupee, CheckCircle2 } from 'lucide-react';
import { logAuditEvent } from '../../../services/auditService';
import { getAdminAuthHeaders } from '../../../utils/adminAuth';
import { fetchJsonWithProxyRetry } from '../../../utils/apiFetch';
import { useToast } from '../../core/contexts/ToastContext';

function getOrderDate(createdAt: any): Date | null {
  if (!createdAt) return null;
  if (typeof createdAt === 'string' || typeof createdAt === 'number') {
    const d = new Date(createdAt);
    return isNaN(d.getTime()) ? null : d;
  }
  if (typeof createdAt.seconds === 'number') {
    return new Date(createdAt.seconds * 1000);
  }
  if (typeof createdAt?.toDate === 'function') {
    return createdAt.toDate();
  }
  return null;
}

export function AnalyticsTab() {
  const { showToast } = useToast();
  const [data, setData] = useState<{ date: string; revenue: number; ordersCount: number }[]>([]);
  const [rawOrders, setRawOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAnalytics = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const headers = await getAdminAuthHeaders();
      const { res, data: body } = await fetchJsonWithProxyRetry('/api/admin/orders?status=all&pageSize=200', { headers });
      const orders: Order[] = res.ok && body?.success && Array.isArray(body.orders) ? body.orders : [];
      setRawOrders(orders);

      const chartData = [];
      for (let i = 6; i >= 0; i--) {
        const date = subDays(new Date(), i);
        const dayOrders = orders.filter((o) => {
          const d = getOrderDate(o.createdAt);
          return d && isSameDay(d, date);
        });

        const revenue = dayOrders
          .filter(
            (o) =>
              o.paymentStatus === 'paid' ||
              ['delivered', 'completed'].includes(String(o.orderStatus || o.status || '').toLowerCase())
          )
          .reduce((sum, o) => sum + Number(o.grandTotal ?? o.amount ?? 0), 0);

        chartData.push({
          date: format(date, 'MMM dd'),
          revenue,
          ordersCount: dayOrders.length,
        });
      }

      setData(chartData);
    } catch (err) {
      console.error('Error loading analytics:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics(false);
  }, [loadAnalytics]);

  const summary = useMemo(() => {
    const sevenDayRevenue = data.reduce((sum, d) => sum + d.revenue, 0);
    const sevenDayOrders = data.reduce((sum, d) => sum + d.ordersCount, 0);
    const paidOrders = rawOrders.filter(
      (o) =>
        o.paymentStatus === 'paid' ||
        ['delivered', 'completed'].includes(String(o.orderStatus || o.status || '').toLowerCase())
    );
    const paidTotal = paidOrders.reduce((sum, o) => sum + Number(o.grandTotal ?? o.amount ?? 0), 0);
    const avgOrderValue = paidOrders.length > 0 ? Math.round(paidTotal / paidOrders.length) : 0;
    const paidRate = rawOrders.length > 0 ? Math.round((paidOrders.length / rawOrders.length) * 100) : 0;
    return { sevenDayRevenue, sevenDayOrders, avgOrderValue, paidRate };
  }, [data, rawOrders]);

  const exportCsv = () => {
    if (rawOrders.length === 0) {
      showToast('No orders available to export yet.', 'info');
      return;
    }
    const headers = ['OrderID,Customer,Phone,Amount,Status,PaymentMethod,CreatedAt'];
    const rows = rawOrders.map((o) => {
      const d = getOrderDate(o.createdAt);
      return [
        o.orderId || o.id,
        `"${(o.shippingDetails?.name || '').replace(/"/g, '""')}"`,
        o.shippingDetails?.phone || '',
        Number(o.grandTotal ?? o.amount ?? 0),
        o.orderStatus || o.status || '',
        o.paymentMethod || '',
        d ? d.toISOString() : '',
      ].join(',');
    });
    const blob = new Blob([headers.concat(rows).join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jiyoo-orders-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    logAuditEvent('EXPORT_ANALYTICS_CSV', 'ORDERS', `Exported ${rawOrders.length} orders to CSV`);
    showToast(`Exported ${rawOrders.length} order${rawOrders.length === 1 ? '' : 's'} to CSV.`, 'success');
  };

  const exportJson = () => {
    if (rawOrders.length === 0) {
      showToast('No orders available to export yet.', 'info');
      return;
    }
    const blob = new Blob([JSON.stringify(rawOrders, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jiyoo-orders-${format(new Date(), 'yyyy-MM-dd')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    logAuditEvent('EXPORT_ANALYTICS_JSON', 'ORDERS', `Exported ${rawOrders.length} orders to JSON`);
    showToast(`Exported ${rawOrders.length} order${rawOrders.length === 1 ? '' : 's'} to JSON.`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">
            Usage &amp; Analytics
          </h2>
          <p className="text-stone-500 text-sm mt-0.5">
            7-day revenue trajectory, order conversion, and downloadable order reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadAnalytics(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-black transition-colors cursor-pointer"
          >
            <FileCode className="w-3.5 h-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* 7-Day Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-stone-200/80">
          <div className="flex items-center justify-between text-stone-500 text-[11px] font-semibold uppercase tracking-wider mb-2">
            <span>7-Day Revenue</span>
            <IndianRupee className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-price-luxury font-bold text-stone-900 tabular-nums">
            ₹{summary.sevenDayRevenue.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-stone-400 mt-1">Paid &amp; delivered orders</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200/80">
          <div className="flex items-center justify-between text-stone-500 text-[11px] font-semibold uppercase tracking-wider mb-2">
            <span>7-Day Orders</span>
            <ShoppingBag className="w-4 h-4 text-stone-700" />
          </div>
          <p className="text-2xl font-price-luxury font-bold text-stone-900 tabular-nums">
            {summary.sevenDayOrders.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-stone-400 mt-1">{rawOrders.length} total tracked orders</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200/80">
          <div className="flex items-center justify-between text-stone-500 text-[11px] font-semibold uppercase tracking-wider mb-2">
            <span>Avg. Order Value</span>
            <TrendingUp className="w-4 h-4 text-sky-700" />
          </div>
          <p className="text-2xl font-price-luxury font-bold text-stone-900 tabular-nums">
            ₹{summary.avgOrderValue.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-stone-400 mt-1">Across settled orders</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200/80">
          <div className="flex items-center justify-between text-stone-500 text-[11px] font-semibold uppercase tracking-wider mb-2">
            <span>Fulfillment / Paid</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-price-luxury font-bold text-stone-900 tabular-nums">
            {summary.paidRate}%
          </p>
          <p className="text-xs text-stone-400 mt-1">Settled order share</p>
        </div>
      </div>

      {/* Revenue Chart */}
      <div className="bg-white p-6 rounded-2xl border border-stone-200/80">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-base font-semibold text-stone-900">7-Day Revenue Trend</h3>
            <p className="text-xs text-stone-500 mt-0.5">Daily settled sales in INR (₹)</p>
          </div>
        </div>
        {loading ? (
          <div className="h-72 rounded-xl bg-stone-100/70 animate-pulse" />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="jiyooRevenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#047857" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#047857" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E3DA" vertical={false} />
                <XAxis dataKey="date" stroke="#78716C" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis
                  stroke="#78716C"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#141312',
                    border: 'none',
                    borderRadius: '12px',
                    color: '#FFFFFF',
                    fontSize: '12px',
                    padding: '10px 14px',
                  }}
                  labelStyle={{ color: '#A8A29E', marginBottom: '4px', fontWeight: 600 }}
                  formatter={(value: any, name: any) =>
                    name === 'revenue'
                      ? [`₹${Number(value || 0).toLocaleString('en-IN')}`, 'Revenue']
                      : [Number(value || 0), 'Orders']
                  }
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#047857"
                  strokeWidth={2.25}
                  fill="url(#jiyooRevenueFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}

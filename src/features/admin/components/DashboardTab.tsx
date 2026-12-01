import { useState, useEffect, useCallback } from 'react';
import { PRODUCTS } from '../../../constants/data';
import { getAdminAuthHeaders } from '../../../utils/adminAuth';
import { fetchJsonWithProxyRetry } from '../../../utils/apiFetch';
import {
  Users,
  ShoppingBag,
  IndianRupee,
  Package,
  CheckCircle2,
  Clock,
  RefreshCw,
  ArrowUpRight,
  ArrowRight,
  CreditCard,
} from 'lucide-react';
import { format } from 'date-fns';
import type { AdminTab } from './AdminPanel';

interface DashboardTabProps {
  onNavigateTab?: (tab: AdminTab) => void;
}

export function DashboardTab({ onNavigateTab }: DashboardTabProps) {
  const [stats, setStats] = useState({
    totalUsers: 1,
    totalOrders: 0,
    paidOrdersCount: 0,
    pendingOrdersCount: 0,
    totalRevenue: 0,
    totalProducts: PRODUCTS.length,
    razorpayConfigured: false,
  });
  const [recentOrders, setRecentOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchStats = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const headers = await getAdminAuthHeaders();
      const { res, data } = await fetchJsonWithProxyRetry('/api/admin/stats', { headers });
      if (res.ok && data?.success) {
        setStats({
          totalUsers: data.stats?.totalUsers ?? 1,
          totalOrders: data.stats?.totalOrders ?? 0,
          paidOrdersCount: data.stats?.paidOrdersCount ?? 0,
          pendingOrdersCount: data.stats?.pendingOrdersCount ?? 0,
          totalRevenue: data.stats?.totalRevenue ?? 0,
          totalProducts: data.stats?.totalProducts || PRODUCTS.length,
          razorpayConfigured: Boolean(data.stats?.razorpayConfigured),
        });
        setRecentOrders(Array.isArray(data.recentOrders) ? data.recentOrders : []);
      }
    } catch (error) {
      console.error('Failed to load dashboard stats:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchStats(false);
  }, [fetchStats]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-7 w-52 bg-stone-200/70 rounded-lg animate-pulse" />
            <div className="h-4 w-72 bg-stone-200/50 rounded animate-pulse" />
          </div>
          <div className="h-9 w-24 bg-stone-200/60 rounded-lg animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="bg-white p-5 rounded-2xl border border-stone-200/80 space-y-3">
              <div className="h-4 w-24 bg-stone-200/70 rounded animate-pulse" />
              <div className="h-8 w-28 bg-stone-200/80 rounded animate-pulse" />
              <div className="h-3 w-36 bg-stone-100 rounded animate-pulse" />
            </div>
          ))}
        </div>
        <div className="bg-white rounded-2xl border border-stone-200/80 p-6 space-y-3">
          <div className="h-5 w-44 bg-stone-200/70 rounded animate-pulse" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-12 w-full bg-stone-100/80 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const statCards: Array<{
    label: string;
    value: string;
    sub: string;
    icon: typeof IndianRupee;
    accent: string;
    targetTab: AdminTab;
  }> = [
    {
      label: 'Total Revenue',
      value: `₹${stats.totalRevenue.toLocaleString('en-IN')}`,
      sub: `${stats.paidOrdersCount} paid / fulfilled orders`,
      icon: IndianRupee,
      accent: 'text-emerald-700 bg-emerald-50',
      targetTab: 'payments',
    },
    {
      label: 'Total Orders',
      value: stats.totalOrders.toLocaleString('en-IN'),
      sub: `${stats.pendingOrdersCount} active in queue`,
      icon: ShoppingBag,
      accent: 'text-stone-800 bg-stone-100',
      targetTab: 'orders',
    },
    {
      label: 'Registered Accounts',
      value: stats.totalUsers.toLocaleString('en-IN'),
      sub: 'Store customer accounts',
      icon: Users,
      accent: 'text-amber-700 bg-amber-50',
      targetTab: 'users',
    },
    {
      label: 'Live Catalog',
      value: stats.totalProducts.toLocaleString('en-IN'),
      sub: 'Retail & Wholesale items',
      icon: Package,
      accent: 'text-sky-700 bg-sky-50',
      targetTab: 'products',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">
            Store Overview
          </h2>
          <p className="text-stone-500 text-sm mt-0.5">
            Live revenue, order fulfillment, and catalog summary for JIYOO.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateTab?.('payments')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-stone-200/90 text-xs font-medium text-stone-700 hover:border-stone-300 transition-colors cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5 text-emerald-700" />
            <span>
              {stats.razorpayConfigured ? 'Razorpay Live' : 'COD & WhatsApp Active'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => fetchStats(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-900 text-white text-xs font-medium hover:bg-black transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat) => (
          <button
            key={stat.label}
            type="button"
            onClick={() => onNavigateTab?.(stat.targetTab)}
            className="group text-left bg-white p-5 rounded-2xl border border-stone-200/80 hover:border-stone-300 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${stat.accent}`}>
                <stat.icon className="w-5 h-5" />
              </div>
              <ArrowUpRight className="w-4 h-4 text-stone-300 group-hover:text-stone-700 transition-colors" />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              {stat.label}
            </p>
            <p className="text-2xl font-price-luxury font-bold text-stone-900 mt-1 tabular-nums tracking-tight">
              {stat.value}
            </p>
            <p className="text-xs text-stone-400 mt-1">{stat.sub}</p>
          </button>
        ))}
      </div>

      {/* Recent Orders Table */}
      <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-stone-100 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-semibold text-stone-900 text-base">Recent Orders</h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Latest customer orders across Online, COD, and WhatsApp Express
            </p>
          </div>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 shrink-0 cursor-pointer"
            >
              <span>View all orders</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {recentOrders.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <ShoppingBag className="w-9 h-9 text-stone-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-stone-800">No orders placed yet</p>
            <p className="text-xs text-stone-500 mt-1">
              Incoming storefront orders will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider bg-stone-50/80 border-b border-stone-100">
                <tr>
                  <th className="px-5 py-3">Order ID</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Method</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Placed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {recentOrders.map((o) => {
                  const status = String(o.orderStatus || o.status || 'pending');
                  const isPaid = o.paymentStatus === 'paid';
                  return (
                    <tr
                      key={o.id}
                      onClick={() => onNavigateTab?.('orders')}
                      className="hover:bg-stone-50/80 transition-colors cursor-pointer"
                    >
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-stone-900">
                        {o.orderId || o.id}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-stone-900">
                          {o.shippingDetails?.name || 'Customer'}
                        </div>
                        {o.shippingDetails?.phone && (
                          <div className="text-xs text-stone-400 font-mono tabular-nums">
                            {o.shippingDetails.phone}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-stone-600">
                        {o.paymentMethod || 'Cash on Delivery'}
                      </td>
                      <td className="px-5 py-3.5 text-right font-price-luxury font-bold text-stone-900 tabular-nums">
                        ₹{Number(o.grandTotal ?? o.amount ?? 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold capitalize ${
                            isPaid ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {isPaid ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right text-xs text-stone-500 font-mono tabular-nums whitespace-nowrap">
                        {o.createdAt
                          ? (() => {
                              const d = new Date(o.createdAt);
                              return isNaN(d.getTime()) ? 'Recent' : format(d, 'MMM d, HH:mm');
                            })()
                          : 'Recent'}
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

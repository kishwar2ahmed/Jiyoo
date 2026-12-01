import { useState, useEffect, useCallback } from 'react';
import { Order } from '../../../types';
import {
  ExternalLink,
  Search,
  RefreshCw,
  ArrowUpRight,
  IndianRupee,
  ShieldCheck,
  AlertTriangle,
  Smartphone,
  CreditCard,
} from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '../../core/contexts/ToastContext';
import { getAdminAuthHeaders } from '../../../utils/adminAuth';
import { fetchJsonWithProxyRetry } from '../../../utils/apiFetch';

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

export function PaymentsTab() {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | 'razorpay' | 'cod' | 'whatsapp'>('all');
  const [gatewayStatus, setGatewayStatus] = useState<{
    configured: boolean;
    keyId: string | null;
    supportedMethods: string[];
  }>({
    configured: false,
    keyId: null,
    supportedMethods: ['card', 'upi', 'netbanking', 'wallet'],
  });

  const fetchPaymentData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const headers = await getAdminAuthHeaders();
      const [ordersResult, cfgResult] = await Promise.all([
        fetchJsonWithProxyRetry('/api/admin/orders?status=all&pageSize=100', { headers }),
        fetchJsonWithProxyRetry('/api/razorpay/config'),
      ]);
      if (ordersResult.res.ok && ordersResult.data?.success && Array.isArray(ordersResult.data.orders)) {
        setOrders(ordersResult.data.orders);
      }
      const cfg = cfgResult.data;
      if (cfgResult.res.ok && cfg?.success) {
        setGatewayStatus({
          configured: Boolean(cfg.configured),
          keyId: typeof cfg.keyId === 'string' ? cfg.keyId : null,
          supportedMethods: Array.isArray(cfg.supportedMethods) ? cfg.supportedMethods : ['card', 'upi', 'netbanking', 'wallet'],
        });
      }
    } catch (err) {
      console.error('Error loading orders in PaymentsTab:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchPaymentData(false);
    const timer = window.setInterval(() => fetchPaymentData(false), 15000);
    return () => window.clearInterval(timer);
  }, [fetchPaymentData]);

  const getPaymentStatus = (order: Order) => {
    if (order.paymentStatus) return order.paymentStatus;
    return ['paid', 'completed', 'delivered'].includes(order.status || '') ? 'paid' : 'unpaid';
  };

  const getPaymentReference = (order: Order) => {
    return order.razorpay_payment_id || (order as any).razorpayPaymentId || order.utrNumber || '—';
  };

  const getOrderAmount = (order: Order) => {
    return Number(order.grandTotal ?? order.amount ?? 0) || 0;
  };

  const getPaymentMethod = (order: Order) => {
    return (order.paymentMethod || '').toLowerCase();
  };

  const updatePaymentStatus = async (order: Order, newStatus: string) => {
    try {
      const headers = await getAdminAuthHeaders(true);
      const endpoint =
        newStatus === 'refunded'
          ? `/api/admin/orders/${order.id}/refund`
          : `/api/admin/orders/${order.id}/payment-status`;
      const { res, data } = await fetchJsonWithProxyRetry(endpoint, {
        method: 'POST',
        headers,
        body: newStatus === 'refunded' ? undefined : JSON.stringify({ status: newStatus }),
      });
      if (!res.ok || !data?.success) {
        showToast(data?.error || 'Could not update payment status', 'error');
        return;
      }

      const updatePayload = {
        paymentStatus: data.paymentStatus || newStatus,
        ...(data.orderStatus ? { status: data.orderStatus, orderStatus: data.orderStatus } : {}),
      };
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...updatePayload } : o)));
      showToast('Payment status updated.', 'success');
    } catch (err) {
      console.error('Failed to update status:', err);
      showToast('Could not update payment status', 'error');
    }
  };

  const paidOrders = orders.filter((o) => getPaymentStatus(o) === 'paid');

  const razorpayOrders = paidOrders.filter(
    (o) => getPaymentMethod(o).includes('razorpay') || getPaymentMethod(o).includes('online')
  );
  const whatsappOrders = paidOrders.filter((o) => getPaymentMethod(o).includes('whatsapp'));
  const codOrders = paidOrders.filter(
    (o) => getPaymentMethod(o).includes('cod') || getPaymentMethod(o).includes('cash')
  );

  const razorpayTotal = razorpayOrders.reduce((sum, o) => sum + getOrderAmount(o), 0);
  const whatsappTotal = whatsappOrders.reduce((sum, o) => sum + getOrderAmount(o), 0);
  const codTotal = codOrders.reduce((sum, o) => sum + getOrderAmount(o), 0);
  const grandTotal = paidOrders.reduce((sum, o) => sum + getOrderAmount(o), 0);

  const filteredOrders = orders.filter((o) => {
    const method = getPaymentMethod(o);
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      String(o.id || '').toLowerCase().includes(q) ||
      String(o.orderId || '').toLowerCase().includes(q) ||
      String(o.shippingDetails?.name || '').toLowerCase().includes(q) ||
      String(getPaymentReference(o) || '').toLowerCase().includes(q);

    if (!matchesSearch) return false;
    if (methodFilter === 'razorpay') return method.includes('razorpay') || method.includes('online');
    if (methodFilter === 'whatsapp') return method.includes('whatsapp');
    if (methodFilter === 'cod') return method.includes('cod') || method.includes('cash');
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <h2 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">
            Payments &amp; Settlement Ledger
          </h2>
          <p className="text-stone-500 text-sm mt-0.5">
            Razorpay online payments, Cash on Delivery collections, and WhatsApp Express reconciliation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchPaymentData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a
            href="https://dashboard.razorpay.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 bg-stone-900 text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-black transition-colors"
          >
            <span>Razorpay Dashboard</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Gateway Config Summary */}
      <div
        className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          gatewayStatus.configured
            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
            : 'bg-amber-50/70 border-amber-200 text-amber-950'
        }`}
      >
        <div className="flex items-start gap-3">
          {gatewayStatus.configured ? (
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div>
            <h3 className="text-sm font-semibold">
              {gatewayStatus.configured
                ? 'Razorpay Live Payment Gateway Active'
                : 'Razorpay Keys Not Configured in Server Environment'}
            </h3>
            <p className="text-xs mt-1 leading-relaxed opacity-85">
              {gatewayStatus.configured
                ? `Key ID ${gatewayStatus.keyId} is live for Cards, UPI Apps, Netbanking, and Wallets with HMAC-SHA256 verification.`
                : 'Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET in your server environment to accept live online payments. Cash on Delivery and WhatsApp Express remain active.'}
            </p>
          </div>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-stone-200/80">
          <div className="flex items-center justify-between text-stone-500 text-[11px] font-semibold uppercase tracking-wider mb-2">
            <span>Total Settled</span>
            <IndianRupee className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-price-luxury font-bold text-stone-900 tabular-nums">
            ₹{grandTotal.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-stone-400 mt-1 tabular-nums">{paidOrders.length} paid orders</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200/80">
          <div className="flex items-center justify-between text-stone-500 text-[11px] font-semibold uppercase tracking-wider mb-2">
            <span>Razorpay Online</span>
            <ArrowUpRight className="w-4 h-4 text-sky-700" />
          </div>
          <p className="text-2xl font-price-luxury font-bold text-stone-900 tabular-nums">
            ₹{razorpayTotal.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-stone-400 mt-1 tabular-nums">{razorpayOrders.length} verified transactions</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200/80">
          <div className="flex items-center justify-between text-stone-500 text-[11px] font-semibold uppercase tracking-wider mb-2">
            <span>Cash on Delivery</span>
            <CreditCard className="w-4 h-4 text-amber-700" />
          </div>
          <p className="text-2xl font-price-luxury font-bold text-stone-900 tabular-nums">
            ₹{codTotal.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-stone-400 mt-1 tabular-nums">{codOrders.length} collected orders</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200/80">
          <div className="flex items-center justify-between text-stone-500 text-[11px] font-semibold uppercase tracking-wider mb-2">
            <span>WhatsApp Express</span>
            <Smartphone className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-price-luxury font-bold text-stone-900 tabular-nums">
            ₹{whatsappTotal.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-stone-400 mt-1 tabular-nums">{whatsappOrders.length} concierge orders</p>
        </div>
      </div>

      {/* Transactions Ledger */}
      <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
        <div className="p-4 border-b border-stone-100 flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Order ID, customer, Payment ID..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl outline-none focus:border-emerald-700 focus:bg-white transition-colors"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(['all', 'razorpay', 'cod', 'whatsapp'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethodFilter(m)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer shrink-0 ${
                  methodFilter === m
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 bg-stone-100/80 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <CreditCard className="w-9 h-9 text-stone-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-stone-800">No matching transactions</p>
            <p className="text-xs text-stone-500 mt-1">
              Payment transactions will appear here as orders are placed.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-stone-50/80 text-stone-500 text-[11px] font-semibold uppercase tracking-wider border-b border-stone-100">
                <tr>
                  <th className="px-5 py-3">Order</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Method / Reference</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredOrders.map((order) => {
                  const d = getOrderDate(order.createdAt);
                  const payStatus = getPaymentStatus(order);
                  return (
                    <tr key={order.id} className="hover:bg-stone-50/70 transition-colors">
                      <td className="px-5 py-3.5 font-mono text-xs">
                        <div className="font-semibold text-stone-900">
                          #{String(order.orderId || order.id).slice(-8)}
                        </div>
                        <div className="text-stone-400 tabular-nums">
                          {d ? format(d, 'MMM dd, hh:mm a') : '—'}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-stone-900">
                          {order.shippingDetails?.name || 'Guest'}
                        </div>
                        <div className="text-xs text-stone-400 font-mono tabular-nums">
                          {order.shippingDetails?.phone || ''}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="uppercase text-xs font-semibold text-stone-700">
                          {order.paymentMethod || 'N/A'}
                        </div>
                        <div className="font-mono text-xs text-stone-400">
                          Ref: {getPaymentReference(order)}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right font-price-luxury font-bold text-stone-900 tabular-nums">
                        ₹{getOrderAmount(order).toLocaleString('en-IN')}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <select
                          aria-label={`Payment status for order ${order.orderId || order.id}`}
                          value={payStatus}
                          onChange={(e) => updatePaymentStatus(order, e.target.value)}
                          className="text-xs font-semibold rounded-lg border border-stone-200 px-2.5 py-2 bg-stone-50 text-stone-800 cursor-pointer"
                        >
                          <option value="unpaid">Unpaid</option>
                          <option value="payment_pending">Pending Verification</option>
                          <option value="paid">Paid</option>
                          <option value="refunded">Refunded</option>
                          <option value="failed">Failed</option>
                        </select>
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

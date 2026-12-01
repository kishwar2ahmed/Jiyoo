import { useState, useEffect, useCallback } from 'react';
import { Send, BellRing, Info, RefreshCw } from 'lucide-react';
import { getAdminAuthHeaders, adminFetchCollection } from '../../../utils/adminAuth';
import { fetchJsonWithProxyRetry } from '../../../utils/apiFetch';
import { logAuditEvent } from '../../../services/auditService';

export function MarketingTab() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [subscriberCount, setSubscriberCount] = useState<number | null>(null);
  const [loadingCount, setLoadingCount] = useState(true);
  const [status, setStatus] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const loadSubscribers = useCallback(async () => {
    setLoadingCount(true);
    try {
      const users = await adminFetchCollection('users');
      let count = 0;
      users.forEach((data: any) => {
        if (data.fcmTokens && Array.isArray(data.fcmTokens)) {
          count += data.fcmTokens.filter(Boolean).length;
        }
      });
      setSubscriberCount(count);
    } catch {
      setSubscriberCount(0);
    } finally {
      setLoadingCount(false);
    }
  }, []);

  useEffect(() => {
    loadSubscribers();
  }, [loadSubscribers]);

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;

    setSending(true);
    setStatus(null);
    try {
      const users = await adminFetchCollection('users');
      const tokens: string[] = [];
      users.forEach((data: any) => {
        if (data.fcmTokens && Array.isArray(data.fcmTokens)) {
          tokens.push(...data.fcmTokens.filter(Boolean));
        }
      });
      setSubscriberCount(tokens.length);

      if (tokens.length === 0) {
        setStatus({
          type: 'info',
          message:
            'No customer devices are subscribed to push notifications yet. Push broadcasts will deliver automatically once shoppers enable notifications.',
        });
        setSending(false);
        return;
      }

      const headers = await getAdminAuthHeaders(true);
      const { res, data } = await fetchJsonWithProxyRetry('/api/send-notification', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          tokens,
          title: title.trim(),
          body: body.trim(),
        }),
      });

      if (res.ok && data?.success) {
        logAuditEvent('SEND_BROADCAST', 'SYSTEM', `Push sent to ${tokens.length} devices: "${title.trim()}"`);
        setStatus({ type: 'success', message: `Notification sent to ${tokens.length} registered device${tokens.length === 1 ? '' : 's'}.` });
        setTitle('');
        setBody('');
      } else {
        setStatus({ type: 'error', message: data?.error || 'Failed to send notification.' });
      }
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', message: 'An error occurred while sending.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">
            Marketing &amp; Broadcasts
          </h2>
          <p className="text-stone-500 text-sm mt-0.5">
            Send real-time push offers and arrival alerts to opted-in customer devices.
          </p>
        </div>
        <button
          type="button"
          onClick={loadSubscribers}
          disabled={loadingCount}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingCount ? 'animate-spin' : ''}`} />
          <span className="tabular-nums">
            {loadingCount ? 'Checking devices...' : `${subscriberCount ?? 0} subscribed devices`}
          </span>
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200/80 p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-700">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-semibold text-stone-900">Push Notification Campaign</h3>
            <p className="text-xs text-stone-500">
              Delivers via Firebase Cloud Messaging to all registered storefront subscribers.
            </p>
          </div>
        </div>

        {status && (
          <div
            className={`p-4 rounded-xl mb-5 text-xs font-medium flex items-start gap-2.5 border ${
              status.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : status.type === 'info'
                ? 'bg-amber-50 text-amber-900 border-amber-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{status.message}</span>
          </div>
        )}

        <form onSubmit={handleSendNotification} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">Notification Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:outline-none focus:border-emerald-700 focus:bg-white transition-colors"
              placeholder="e.g. Fresh Kashmiri Apples Back in Stock"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">Message Body</label>
            <textarea
              required
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:outline-none focus:border-emerald-700 focus:bg-white transition-colors"
              placeholder="Order today for 30-minute express delivery..."
            />
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center justify-center gap-2 w-full sm:w-auto bg-stone-900 text-white px-6 py-2.5 rounded-xl text-sm font-semibold hover:bg-black transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {sending ? 'Sending...' : 'Send Push Notification'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

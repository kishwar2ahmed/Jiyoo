import React, { useState, useEffect } from 'react';
import { Save, Store, Phone, Mail, ShieldCheck, Bell, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { useSettings } from '../../../contexts/SettingsContext';
import { useToast } from '../../core/contexts/ToastContext';
import { ImageUpload } from './ImageUpload';
import { logAuditEvent } from '../../../services/auditService';
import { getAdminAuthHeaders } from '../../../utils/adminAuth';
import { fetchJsonWithProxyRetry } from '../../../utils/apiFetch';

export function SettingsTab() {
  const { settings, updateSettings } = useSettings();
  const { showToast } = useToast();

  const [storeName, setStoreName] = useState(settings.storeName || 'JIYOO Premium Products');
  const [logoUrl, setLogoUrl] = useState(settings.logoUrl || '/jiyoo.logo.jpeg');
  const [developerImageUrl, setDeveloperImageUrl] = useState(
    settings.developerImageUrl || '/developer.png'
  );
  const [contactEmail, setContactEmail] = useState(settings.contactEmail || 'shamsjiyoo@gmail.com');
  const [contactPhone, setContactPhone] = useState(settings.contactPhone || '+91 97393 91891');
  const [whatsappNumber, setWhatsappNumber] = useState(settings.whatsappNumber || '919739391891');

  const [founderName, setFounderName] = useState(settings.aboutUs?.founderName || 'Syed Shams');
  const [founderRole, setFounderRole] = useState(settings.aboutUs?.founderRole || 'Founder & CEO');
  const [mdName, setMdName] = useState(settings.aboutUs?.mdName || 'Dr. Mehraj Sultana');
  const [mdRole, setMdRole] = useState(settings.aboutUs?.mdRole || 'Managing Director (MD)');
  const [marketedBy, setMarketedBy] = useState(settings.aboutUs?.marketedBy || 'Shams');
  const [fssaiNumber, setFssaiNumber] = useState(settings.aboutUs?.fssaiNumber || '21226112000732');
  const [udyamNumber, setUdyamNumber] = useState(
    settings.aboutUs?.udyamNumber || 'UDYAM-KR-19-0005999'
  );
  const [introText, setIntroText] = useState(settings.aboutUs?.introText || '');
  const [objectiveText, setObjectiveText] = useState(settings.aboutUs?.objectiveText || '');
  const [visionText, setVisionText] = useState(settings.aboutUs?.visionText || '');
  const [standardsText, setStandardsText] = useState(settings.aboutUs?.standardsText || '');
  const [isSaving, setIsSaving] = useState(false);

  // Instant Owner Order Alert Emails state
  const [alertEmailsInput, setAlertEmailsInput] = useState('yoyokishwar@gmail.com, shamsjiyoo@gmail.com');
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [smtpUserMasked, setSmtpUserMasked] = useState<string | null>(null);
  const [telegramConfigured, setTelegramConfigured] = useState(false);
  const [savingAlerts, setSavingAlerts] = useState(false);
  const [testingAlert, setTestingAlert] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const headers = await getAdminAuthHeaders();
        const { res, data } = await fetchJsonWithProxyRetry('/api/admin/alerts/config', { headers });
        if (!active || !res.ok || !data?.success) return;
        if (Array.isArray(data.recipients) && data.recipients.length > 0) {
          setAlertEmailsInput(data.recipients.join(', '));
        }
        setSmtpConfigured(Boolean(data.smtpConfigured));
        setSmtpUserMasked(data.smtpUserMasked || null);
        setTelegramConfigured(Boolean(data.telegramConfigured));
      } catch {
        // non-blocking
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveAlertEmails = async () => {
    setSavingAlerts(true);
    try {
      const headers = await getAdminAuthHeaders(true);
      const { res, data } = await fetchJsonWithProxyRetry('/api/admin/alerts/config', {
        method: 'POST',
        headers,
        body: JSON.stringify({ emails: alertEmailsInput }),
      });
      if (!res.ok || !data?.success) {
        showToast(data?.error || 'Could not save alert email addresses.', 'error');
        return;
      }
      if (Array.isArray(data.recipients)) {
        setAlertEmailsInput(data.recipients.join(', '));
      }
      showToast('Instant order alert email recipients saved!', 'success');
    } catch {
      showToast('Failed to save alert emails.', 'error');
    } finally {
      setSavingAlerts(false);
    }
  };

  const handleSendTestAlert = async () => {
    setTestingAlert(true);
    try {
      const headers = await getAdminAuthHeaders(true);
      const { res, data } = await fetchJsonWithProxyRetry('/api/admin/alerts/test-email', {
        method: 'POST',
        headers,
        body: JSON.stringify({}),
      });
      if (!res.ok || !data?.success) {
        showToast(data?.error || 'Could not send test alert email.', 'error');
        return;
      }
      showToast(data.message || 'Test order alert email sent!', 'success');
    } catch {
      showToast('Failed to send test alert email.', 'error');
    } finally {
      setTestingAlert(false);
    }
  };

  useEffect(() => {
    setStoreName(settings.storeName || 'JIYOO Premium Products');
    setLogoUrl(settings.logoUrl || '/jiyoo.logo.jpeg');
    setDeveloperImageUrl(settings.developerImageUrl || '/developer.png');
    setContactEmail(settings.contactEmail || 'shamsjiyoo@gmail.com');
    setContactPhone(settings.contactPhone || '+91 97393 91891');
    setWhatsappNumber(settings.whatsappNumber || '919739391891');
    setFounderName(settings.aboutUs?.founderName || 'Syed Shams');
    setFounderRole(settings.aboutUs?.founderRole || 'Founder & CEO');
    setMdName(settings.aboutUs?.mdName || 'Dr. Mehraj Sultana');
    setMdRole(settings.aboutUs?.mdRole || 'Managing Director (MD)');
    setMarketedBy(settings.aboutUs?.marketedBy || 'Shams');
    setFssaiNumber(settings.aboutUs?.fssaiNumber || '21226112000732');
    setUdyamNumber(settings.aboutUs?.udyamNumber || 'UDYAM-KR-19-0005999');
    setIntroText(settings.aboutUs?.introText || '');
    setObjectiveText(settings.aboutUs?.objectiveText || '');
    setVisionText(settings.aboutUs?.visionText || '');
    setStandardsText(settings.aboutUs?.standardsText || '');
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await updateSettings({
        storeName,
        logoUrl,
        developerImageUrl,
        contactEmail,
        contactPhone,
        whatsappNumber,
        aboutUs: {
          ...settings.aboutUs,
          founderName,
          founderRole,
          mdName,
          mdRole,
          marketedBy,
          contactPhone,
          fssaiNumber,
          udyamNumber,
          introText,
          objectiveText,
          visionText,
          standardsText,
        },
      });
      logAuditEvent('UPDATE_STORE_SETTINGS', 'SETTINGS', `Updated global store settings for ${storeName}`);
      showToast('Store settings saved successfully!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to save settings', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-brand-black">Store Settings &amp; Branding</h2>
          <p className="text-brand-gray-500">
            Manage brand identity, contact numbers, leadership details, and legal registrations.
          </p>
        </div>
        <button
          type="submit"
          disabled={isSaving}
          className="flex items-center gap-2 bg-brand-black text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-brand-gray-900 transition-colors disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {isSaving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      {/* Instant Owner Order Alert Notifications Card */}
      <div className="bg-white rounded-2xl border border-emerald-200 p-6 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-brand-black flex items-center gap-2">
              <Bell className="w-5 h-5 text-emerald-600" />
              Instant Owner Order Alerts (Gmail &amp; Telegram)
            </h3>
            <p className="text-xs text-brand-gray-500 mt-0.5">
              Every new COD, WhatsApp Express, Online Payment order &amp; Freshness Replacement request sends an instant alert to these emails.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${
              smtpConfigured
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-900 border-amber-200'
            }`}>
              {smtpConfigured ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <AlertCircle className="w-3.5 h-3.5 text-amber-600" />}
              {smtpConfigured ? `SMTP Active (${smtpUserMasked || 'connected'})` : 'SMTP Secrets Needed'}
            </span>
            {telegramConfigured && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" /> Telegram Active
              </span>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-brand-gray-700">
            Owner Notification Emails (comma-separated)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={alertEmailsInput}
              onChange={(e) => setAlertEmailsInput(e.target.value)}
              placeholder="yoyokishwar@gmail.com, shamsjiyoo@gmail.com"
              className="flex-1 px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm font-mono"
            />
            <button
              type="button"
              disabled={savingAlerts}
              onClick={handleSaveAlertEmails}
              className="px-4 py-2 rounded-lg bg-brand-black text-white text-xs font-bold hover:bg-brand-gray-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {savingAlerts ? 'Saving...' : 'Save Emails'}
            </button>
            <button
              type="button"
              disabled={testingAlert}
              onClick={handleSendTestAlert}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              {testingAlert ? 'Sending...' : 'Send Test Alert'}
            </button>
          </div>
          {!smtpConfigured && (
            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 leading-relaxed">
              <strong>1-Time Free Gmail Setup (₹0):</strong> To send instant emails to <strong>yoyokishwar@gmail.com</strong> &amp; <strong>shamsjiyoo@gmail.com</strong>, add these 4 keys in <strong>Settings → Secrets</strong>: <code className="font-mono bg-white px-1 rounded">SMTP_HOST=smtp.gmail.com</code>, <code className="font-mono bg-white px-1 rounded">SMTP_PORT=587</code>, <code className="font-mono bg-white px-1 rounded">SMTP_USER=shamsjiyoo@gmail.com</code>, and <code className="font-mono bg-white px-1 rounded">SMTP_PASS=&lt;16-digit Google App Password&gt;</code>.
            </p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-brand-gray-200 p-6 space-y-6 shadow-xs">
        <h3 className="text-lg font-bold text-brand-black flex items-center gap-2">
          <Store className="w-5 h-5 text-emerald-600" />
          Brand Identity &amp; Contact
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">Store Name</label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="w-full px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">
              Support Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-brand-gray-400" />
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">
              Contact Phone
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-brand-gray-400" />
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">
              WhatsApp Order Number
            </label>
            <input
              type="text"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              className="w-full px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
          <ImageUpload
            label="Store Logo"
            value={logoUrl}
            onChange={setLogoUrl}
            storagePathPrefix="store_logo"
          />
          <ImageUpload
            label="Developer Portrait"
            value={developerImageUrl}
            onChange={setDeveloperImageUrl}
            storagePathPrefix="developer_portrait"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-brand-gray-200 p-6 space-y-6 shadow-xs">
        <h3 className="text-lg font-bold text-brand-black flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          Leadership, Marketed By &amp; Legal Registrations
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">
              Founder Name
            </label>
            <input
              type="text"
              value={founderName}
              onChange={(e) => setFounderName(e.target.value)}
              className="w-full px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">
              Founder Role
            </label>
            <input
              type="text"
              value={founderRole}
              onChange={(e) => setFounderRole(e.target.value)}
              className="w-full px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">MD Name</label>
            <input
              type="text"
              value={mdName}
              onChange={(e) => setMdName(e.target.value)}
              className="w-full px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">MD Role</label>
            <input
              type="text"
              value={mdRole}
              onChange={(e) => setMdRole(e.target.value)}
              className="w-full px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">
              Marketed By
            </label>
            <input
              type="text"
              value={marketedBy}
              onChange={(e) => setMarketedBy(e.target.value)}
              className="w-full px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">
              FSSAI License Number
            </label>
            <input
              type="text"
              value={fssaiNumber}
              onChange={(e) => setFssaiNumber(e.target.value)}
              className="w-full px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">
              MSME Udyam Number
            </label>
            <input
              type="text"
              value={udyamNumber}
              onChange={(e) => setUdyamNumber(e.target.value)}
              className="w-full px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm font-mono"
            />
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">
              About Us Intro
            </label>
            <textarea
              rows={3}
              value={introText}
              onChange={(e) => setIntroText(e.target.value)}
              className="w-full px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">
              Our Objective
            </label>
            <textarea
              rows={2}
              value={objectiveText}
              onChange={(e) => setObjectiveText(e.target.value)}
              className="w-full px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">Our Vision</label>
            <textarea
              rows={2}
              value={visionText}
              onChange={(e) => setVisionText(e.target.value)}
              className="w-full px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-brand-gray-700 mb-1">
              Quality &amp; Hygiene Standards
            </label>
            <textarea
              rows={2}
              value={standardsText}
              onChange={(e) => setStandardsText(e.target.value)}
              className="w-full px-3.5 py-2 border border-brand-gray-300 rounded-lg text-sm"
            />
          </div>
        </div>
      </div>
    </form>
  );
}

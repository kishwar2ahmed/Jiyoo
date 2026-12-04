import { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CreditCard,
  X,
  Lock,
  LayoutDashboard,
  Package,
  ShoppingCart,
  Users,
  Tags,
  Settings,
  BarChart,
  Tag,
  Star,
  Truck,
  Megaphone,
  ShieldAlert,
  ShieldCheck,
  MapPin,
  Images,
  KeyRound,
  Smartphone,
  Copy,
  Check,
  Download,
  RefreshCw,
  LogOut,
  AlertTriangle,
  Eye,
  EyeOff,
  ExternalLink,
  ChevronRight,
} from 'lucide-react';
import { useCart } from '../../../contexts/CartContext';
import {
  useModalBackButton,
  isOverlayActive,
  isProgrammaticOverlayDismissal,
} from '../../core/hooks/useModalBackButton';
import { useToast } from '../../core/contexts/ToastContext';
import {
  getStoredAdminSignedToken,
  fetchAdminAuthSetupStatus,
  claimInitialAdminPasscode,
  initiateAdminPrimaryAuth,
  verifyAdmin2FAEnrollment,
  verifyAdmin2FAChallenge,
  fetchAdminSecurityStatus,
  regenerateAdminRecoveryCodes,
  logoutAdminSession,
  Admin2FAEnrollmentPayload,
  AdminSecurityStatus,
} from '../../../utils/adminAuth';

import { DashboardTab } from './DashboardTab';
import { ProductsTab } from './ProductsTab';
import { OrdersTab } from './OrdersTab';
import { PaymentsTab } from './PaymentsTab';
import { UsersTab } from './UsersTab';
import { CategoriesTab } from './CategoriesTab';
import { SettingsTab } from './SettingsTab';

const BannersTab = lazy(() => import('./BannersTab').then((m) => ({ default: m.BannersTab })));
const AnalyticsTab = lazy(() => import('./AnalyticsTab').then((m) => ({ default: m.AnalyticsTab })));
const PromotionsTab = lazy(() => import('./PromotionsTab').then((m) => ({ default: m.PromotionsTab })));
const ReviewsTab = lazy(() => import('./ReviewsTab').then((m) => ({ default: m.ReviewsTab })));
const ShippingTab = lazy(() => import('./ShippingTab').then((m) => ({ default: m.ShippingTab })));
const DeliveryManagementTab = lazy(() => import('./DeliveryManagementTab').then((m) => ({ default: m.DeliveryManagementTab })));
const MarketingTab = lazy(() => import('./MarketingTab').then((m) => ({ default: m.MarketingTab })));
const AuditLogTab = lazy(() => import('./AuditLogTab').then((m) => ({ default: m.AuditLogTab })));

export type AdminTab =
  | 'dashboard'
  | 'banners'
  | 'products'
  | 'orders'
  | 'payments'
  | 'users'
  | 'categories'
  | 'analytics'
  | 'promotions'
  | 'reviews'
  | 'shipping'
  | 'delivery'
  | 'marketing'
  | 'audit'
  | 'settings';

type AuthStep = 'CHECKING' | 'SETUP_CLAIM' | 'PRIMARY_LOGIN' | 'ENROLL_2FA' | 'RECOVERY_CODES' | 'VERIFY_2FA' | 'AUTHENTICATED';

interface NavItem {
  id: AdminTab;
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Overview',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'analytics', label: 'Analytics', icon: BarChart },
    ],
  },
  {
    title: 'Sales & Customers',
    items: [
      { id: 'orders', label: 'Orders', icon: ShoppingCart },
      { id: 'payments', label: 'Payments', icon: CreditCard },
      { id: 'users', label: 'Customers & Roles', icon: Users },
      { id: 'reviews', label: 'Reviews', icon: Star },
    ],
  },
  {
    title: 'Catalog & Storefront',
    items: [
      { id: 'products', label: 'Products', icon: Package },
      { id: 'categories', label: 'Categories', icon: Tags },
      { id: 'banners', label: 'Hero Banners', icon: Images },
      { id: 'promotions', label: 'Promotions', icon: Tag },
      { id: 'marketing', label: 'Marketing', icon: Megaphone },
    ],
  },
  {
    title: 'Operations & System',
    items: [
      { id: 'delivery', label: 'Delivery Zones', icon: MapPin },
      { id: 'shipping', label: 'Shipping Rates', icon: Truck },
      { id: 'audit', label: 'Activity History', icon: ShieldAlert },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ALL_TABS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

const VALID_ADMIN_TABS = new Set<AdminTab>(ALL_TABS.map((t) => t.id));

function getInitialAdminTabFromHash(): AdminTab {
  if (typeof window === 'undefined') return 'dashboard';
  const match = window.location.hash.match(/^#admin\/([a-z-]+)$/i);
  if (match && VALID_ADMIN_TABS.has(match[1] as AdminTab)) {
    return match[1] as AdminTab;
  }
  return 'dashboard';
}

export function AdminPanel({ onClose }: { onClose: () => void }) {
  const { showToast } = useToast();
  const [activeTab, setActiveTabState] = useState<AdminTab>(() => getInitialAdminTabFromHash());
  const activeTabRef = useRef<AdminTab>(activeTab);
  const tabHistoryRef = useRef<AdminTab[]>([]);
  const lastExitHintRef = useRef<number>(0);
  const { user, isAuthLoading } = useCart();

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Lock background storefront scroll while Admin Panel is open
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, []);

  const syncAdminHash = useCallback((tab: AdminTab, mode: 'push' | 'replace') => {
    if (typeof window === 'undefined') return;
    const isIframe = window.self !== window.top;
    if (isIframe) return;
    const targetUrl = `${window.location.pathname}${window.location.search}#admin/${tab}`;
    try {
      if (mode === 'push') {
        window.history.pushState({ jiyooAdminPanel: true, jiyooAdminTab: tab }, '', targetUrl);
      } else {
        window.history.replaceState({ jiyooAdminPanel: true, jiyooAdminTab: tab }, '', targetUrl);
      }
    } catch {
      // Ignore browser history restrictions
    }
  }, []);

  const navigateToTab = useCallback(
    (nextTab: AdminTab) => {
      if (nextTab === activeTabRef.current) return;
      tabHistoryRef.current = [...tabHistoryRef.current.slice(-29), activeTabRef.current];
      activeTabRef.current = nextTab;
      setActiveTabState(nextTab);
      syncAdminHash(nextTab, 'push');
    },
    [syncAdminHash]
  );

  // Keep browser/device Back button inside Admin Panel (navigates tabs instead of kicking out to storefront)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isIframe = window.self !== window.top;
    if (!isIframe) {
      // Establish a base guard entry so pressing Back stays inside Admin Panel
      syncAdminHash(activeTabRef.current, 'replace');
      syncAdminHash(activeTabRef.current, 'push');
    }

    const handleAdminPopState = () => {
      // If an inner modal (Order details, Product form, Confirm, Security) is open, let it close first
      if (isOverlayActive() || isProgrammaticOverlayDismissal()) {
        return;
      }

      // Step back through previous Admin tabs first
      if (tabHistoryRef.current.length > 0) {
        const prevTab = tabHistoryRef.current.pop()!;
        activeTabRef.current = prevTab;
        setActiveTabState(prevTab);
        syncAdminHash(prevTab, 'replace');
        syncAdminHash(prevTab, 'push');
        return;
      }

      // If on any non-dashboard tab, go back to Dashboard
      if (activeTabRef.current !== 'dashboard') {
        activeTabRef.current = 'dashboard';
        setActiveTabState('dashboard');
        syncAdminHash('dashboard', 'replace');
        syncAdminHash('dashboard', 'push');
        return;
      }

      // Already on Dashboard root: stay inside Admin Panel instead of dropping to storefront
      syncAdminHash('dashboard', 'push');
      const now = Date.now();
      if (now - lastExitHintRef.current > 3500) {
        lastExitHintRef.current = now;
        showToast('Stay in Admin Panel — tap "Storefront" when you want to exit.', 'info');
      }
    };

    window.addEventListener('popstate', handleAdminPopState);
    return () => {
      window.removeEventListener('popstate', handleAdminPopState);
    };
  }, [syncAdminHash, showToast]);

  // Server-verified Admin authentication state (in-memory token only)
  const [authStep, setAuthStep] = useState<AuthStep>('CHECKING');
  const [ownerPinInput, setOwnerPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [authError, setAuthError] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(false);

  // 2FA pre-auth & challenge state
  const [preAuthToken, setPreAuthToken] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState('yoyokishwar@gmail.com');
  const [enrollmentData, setEnrollmentData] = useState<Admin2FAEnrollmentPayload | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [useRecoveryMode, setUseRecoveryMode] = useState(false);
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [issuedRecoveryCodes, setIssuedRecoveryCodes] = useState<string[]>([]);
  const [remainingRecoveryCount, setRemainingRecoveryCount] = useState<number>(0);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedRecovery, setCopiedRecovery] = useState(false);

  // In-panel Security modal state
  const [securityStatus, setSecurityStatus] = useState<AdminSecurityStatus | null>(null);
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const [regenTotpCode, setRegenTotpCode] = useState('');
  const [isRegeneratingCodes, setIsRegeneratingCodes] = useState(false);
  const [regenError, setRegenError] = useState('');
  const [regeneratedCodes, setRegeneratedCodes] = useState<string[] | null>(null);

  useModalBackButton(showSecurityModal, () => setShowSecurityModal(false));

  const openSecurityModal = async () => {
    const st = await fetchAdminSecurityStatus();
    if (st) setSecurityStatus(st);
    setRegeneratedCodes(null);
    setRegenError('');
    setShowSecurityModal(true);
  };

  // Countdown timer for brute-force lockout feedback
  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  const handlePrimaryAuthResult = (res: Awaited<ReturnType<typeof initiateAdminPrimaryAuth>>) => {
    if (!res.success) {
      if (res.code === 'ADMIN_SETUP_REQUIRED') {
        setAuthError('');
        setAuthStep('SETUP_CLAIM');
        return;
      }
      setAuthError(res.error || 'Incorrect admin password. Please try again.');
      if (typeof res.remainingAttempts === 'number') setRemainingAttempts(res.remainingAttempts);
      if (typeof res.retryAfterSeconds === 'number') setLockoutSeconds(res.retryAfterSeconds);
      setAuthStep('PRIMARY_LOGIN');
      return;
    }

    setAuthError('');
    setRemainingAttempts(null);
    if (res.email) setVerifiedEmail(res.email);
    if (typeof res.remainingRecoveryCodes === 'number') {
      setRemainingRecoveryCount(res.remainingRecoveryCodes);
    }

    if (res.requires2FA && res.preAuthToken) {
      setPreAuthToken(res.preAuthToken);
      if (res.totpEnrolled) {
        setAuthStep('VERIFY_2FA');
      } else if (res.enrollment) {
        setEnrollmentData(res.enrollment);
        setAuthStep('ENROLL_2FA');
      } else {
        setAuthStep('PRIMARY_LOGIN');
      }
      return;
    }

    if (res.mfaVerified && res.token) {
      fetchAdminSecurityStatus().then((st) => {
        if (st) setSecurityStatus(st);
      });
      setAuthStep('AUTHENTICATED');
    } else {
      setAuthStep('PRIMARY_LOGIN');
    }
  };

  // Verify existing in-memory server-signed session on mount; otherwise check if initial setup is required
  useEffect(() => {
    let cancelled = false;

    const verifyExistingSession = async () => {
      const existingToken = getStoredAdminSignedToken();
      if (existingToken) {
        const status = await fetchAdminSecurityStatus();
        if (!cancelled && status && status.mfaVerified) {
          setSecurityStatus(status);
          setVerifiedEmail(status.email);
          setRemainingRecoveryCount(status.remainingRecoveryCodes);
          setAuthStep('AUTHENTICATED');
          return;
        }
      }

      const setupStatus = await fetchAdminAuthSetupStatus();
      if (!cancelled) {
        if (setupStatus.success && setupStatus.needsSetup) {
          setAuthStep('SETUP_CLAIM');
        } else {
          setAuthStep('PRIMARY_LOGIN');
        }
      }
    };

    verifyExistingSession();
    return () => {
      cancelled = true;
    };
  }, [user, isAuthLoading]);

  const handlePasscodeChange = (nextVal: string) => {
    setOwnerPinInput(nextVal);
    if (authError) setAuthError('');
  };

  const handlePasscodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSigningIn) return;
    const trimmed = ownerPinInput.trim();
    if (!trimmed) {
      setAuthError('Please enter the admin password.');
      return;
    }
    setAuthError('');
    setIsSigningIn(true);
    try {
      const primaryRes = await initiateAdminPrimaryAuth({ ownerPin: trimmed });
      handlePrimaryAuthResult(primaryRes);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSetupClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSigningIn) return;
    const trimmed = ownerPinInput.trim();
    const confirmTrimmed = confirmPinInput.trim();
    if (trimmed.length < 8) {
      setAuthError('Please choose an admin password of at least 8 characters.');
      return;
    }
    if (trimmed !== confirmTrimmed) {
      setAuthError('Passwords do not match. Please re-enter.');
      return;
    }
    setAuthError('');
    setIsSigningIn(true);
    try {
      const res = await claimInitialAdminPasscode(trimmed, confirmTrimmed);
      if (!res.success) {
        if (res.code === 'ADMIN_ALREADY_CLAIMED' || res.code === 'ADMIN_ALREADY_CONFIGURED') {
          setAuthError(res.error || 'Admin password is already set up. Please sign in.');
          setAuthStep('PRIMARY_LOGIN');
          return;
        }
        setAuthError(res.error || 'Could not save admin password. Please try again.');
        return;
      }
      setConfirmPinInput('');
      handlePrimaryAuthResult(res);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleVerify2FAEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const cleanCode = totpCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setAuthError('Please enter the 6-digit code from your authenticator app.');
      return;
    }
    setIsSigningIn(true);
    try {
      const res = await verifyAdmin2FAEnrollment(preAuthToken, cleanCode);
      if (!res.success) {
        setAuthError(res.error || 'Invalid 6-digit authenticator code.');
        if (typeof res.remainingAttempts === 'number') setRemainingAttempts(res.remainingAttempts);
        if (typeof res.retryAfterSeconds === 'number') setLockoutSeconds(res.retryAfterSeconds);
        return;
      }
      const status = await fetchAdminSecurityStatus();
      if (status) setSecurityStatus(status);
      if (Array.isArray(res.recoveryCodes) && res.recoveryCodes.length > 0) {
        setIssuedRecoveryCodes(res.recoveryCodes);
        setAuthStep('RECOVERY_CODES');
      } else {
        setAuthStep('AUTHENTICATED');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleVerify2FAChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const codeToVerify = useRecoveryMode
      ? recoveryCodeInput.trim().toUpperCase()
      : totpCode.replace(/\s+/g, '');

    if (!useRecoveryMode && !/^\d{6}$/.test(codeToVerify)) {
      setAuthError('Please enter the 6-digit TOTP code from your authenticator app.');
      return;
    }
    if (useRecoveryMode && codeToVerify.length < 8) {
      setAuthError('Please enter a valid 2FA Backup Recovery Code (e.g. XXXX-XXXX).');
      return;
    }

    setIsSigningIn(true);
    try {
      const res = await verifyAdmin2FAChallenge(preAuthToken, codeToVerify, useRecoveryMode);
      if (!res.success) {
        setAuthError(res.error || 'Two-factor verification failed.');
        if (typeof res.remainingAttempts === 'number') setRemainingAttempts(res.remainingAttempts);
        if (typeof res.retryAfterSeconds === 'number') setLockoutSeconds(res.retryAfterSeconds);
        return;
      }
      const status = await fetchAdminSecurityStatus();
      if (status) setSecurityStatus(status);
      setAuthStep('AUTHENTICATED');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleCopyText = (text: string, type: 'secret' | 'recovery') => {
    navigator.clipboard?.writeText(text).catch(() => {});
    if (type === 'secret') {
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } else {
      setCopiedRecovery(true);
      setTimeout(() => setCopiedRecovery(false), 2000);
    }
  };

  const handleDownloadRecoveryCodes = (codes: string[]) => {
    const content = [
      'JIYOO ADMIN PORTAL - 2FA BACKUP RECOVERY CODES',
      `Account: ${verifiedEmail || user?.email || 'Admin'}`,
      `Generated: ${new Date().toISOString()}`,
      '--------------------------------------------------',
      'IMPORTANT: Keep these codes in a secure password manager.',
      'Each code can only be used once if you lose access to your authenticator app.',
      '',
      ...codes.map((c, idx) => `${idx + 1}. ${c}`),
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jiyoo-admin-2fa-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRegenerateRecoveryCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegenError('');
    setRegeneratedCodes(null);
    const clean = regenTotpCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(clean)) {
      setRegenError('Enter your current 6-digit Authenticator TOTP code to confirm.');
      return;
    }
    setIsRegeneratingCodes(true);
    try {
      const res = await regenerateAdminRecoveryCodes(clean);
      if (!res.success || !res.recoveryCodes) {
        setRegenError(res.error || 'Failed to regenerate backup recovery codes.');
        return;
      }
      setRegeneratedCodes(res.recoveryCodes);
      setRegenTotpCode('');
      const updatedStatus = await fetchAdminSecurityStatus();
      if (updatedStatus) setSecurityStatus(updatedStatus);
    } finally {
      setIsRegeneratingCodes(false);
    }
  };

  const handleAdminSignOut = async () => {
    await logoutAdminSession();
    setSecurityStatus(null);
    setPreAuthToken('');
    setTotpCode('');
    setRecoveryCodeInput('');
    setOwnerPinInput('');
    setShowSecurityModal(false);
    setAuthStep('PRIMARY_LOGIN');
  };

  if (authStep === 'CHECKING') {
    return (
      <div className="fixed inset-0 z-[100] bg-[#F8F7F4] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 rounded-full border-2 border-stone-200 border-t-emerald-700 animate-spin" />
          <p className="text-xs font-medium text-stone-500">Verifying admin session…</p>
        </div>
      </div>
    );
  }

  if (authStep !== 'AUTHENTICATED') {
    return (
      <div className="fixed inset-0 z-[100] bg-[#F8F7F4] flex flex-col items-center justify-center p-4 overflow-y-auto">
        <div className="w-full max-w-md bg-white border border-stone-200/90 rounded-2xl shadow-[0_12px_40px_rgba(20,19,18,0.06)] p-7 sm:p-9 my-auto">
          {/* Header */}
          <div className="flex flex-col items-center text-center mb-7">
            <div className="w-12 h-12 rounded-2xl bg-stone-900 flex items-center justify-center mb-4 shadow-xs">
              {authStep === 'PRIMARY_LOGIN' || authStep === 'SETUP_CLAIM' ? (
                <Lock className="w-5 h-5 text-emerald-400" />
              ) : (
                <Smartphone className="w-5 h-5 text-emerald-400" />
              )}
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 mb-1">
              JIYOO Store Console
            </p>
            <h2 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">
              {authStep === 'SETUP_CLAIM' && 'Set Up Admin Password'}
              {authStep === 'PRIMARY_LOGIN' && 'Admin Sign In'}
              {authStep === 'ENROLL_2FA' && 'Set Up Authenticator 2FA'}
              {authStep === 'VERIFY_2FA' && 'Two-Factor Verification'}
              {authStep === 'RECOVERY_CODES' && 'Save Your Recovery Codes'}
            </h2>
            <p className="text-stone-500 mt-1.5 text-xs leading-relaxed max-w-xs">
              {authStep === 'SETUP_CLAIM' &&
                'Create a private admin password (minimum 8 characters) to claim ownership of this control panel.'}
              {authStep === 'PRIMARY_LOGIN' &&
                'Enter your admin password to manage orders, inventory, delivery zones, and storefront settings.'}
              {authStep === 'ENROLL_2FA' &&
                `Scan the QR code below with Google Authenticator, Authy, or 1Password for ${verifiedEmail}, then enter the 6-digit code.`}
              {authStep === 'VERIFY_2FA' &&
                `Enter the 6-digit verification code from your authenticator app for ${verifiedEmail}.`}
              {authStep === 'RECOVERY_CODES' &&
                'Store these 8 single-use backup codes safely for emergency sign-in.'}
            </p>
          </div>

          {/* Lockout Banner */}
          {lockoutSeconds > 0 && (
            <div className="mb-4 p-3.5 rounded-xl bg-red-950 text-red-100 border border-red-800 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold uppercase tracking-wider text-red-300">Temporary Lockout Active</p>
                <p className="mt-0.5 text-red-200">
                  Too many failed attempts. Wait{' '}
                  <span className="font-mono font-bold text-white tabular-nums">
                    {Math.floor(lockoutSeconds / 60)}m {lockoutSeconds % 60}s
                  </span>{' '}
                  before trying again.
                </p>
              </div>
            </div>
          )}

          {/* Error Alert */}
          {authError && (
            <div className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium space-y-1">
              <p>{authError}</p>
              {typeof remainingAttempts === 'number' && remainingAttempts > 0 && (
                <p className="text-[11px] text-red-600 font-semibold tabular-nums">
                  Remaining attempts before lockout: {remainingAttempts}
                </p>
              )}
            </div>
          )}

          {/* ONE-TIME FIRST-RUN OWNER PASSWORD SETUP */}
          {authStep === 'SETUP_CLAIM' && (
            <form onSubmit={handleSetupClaim} className="space-y-4">
              <div>
                <label
                  htmlFor="jiyoo-admin-setup-password"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                >
                  Create Admin Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="jiyoo-admin-setup-password"
                    type={showPasscode ? 'text' : 'password'}
                    value={ownerPinInput}
                    onChange={(e) => handlePasscodeChange(e.target.value)}
                    placeholder="At least 8 characters"
                    autoFocus
                    autoComplete="new-password"
                    className="w-full pl-10 pr-11 py-3 bg-stone-50 border border-stone-200 rounded-xl text-sm font-mono text-stone-900 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/10 focus:bg-white transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((prev) => !prev)}
                    aria-label={showPasscode ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 p-2 cursor-pointer"
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label
                  htmlFor="jiyoo-admin-setup-confirm"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                >
                  Confirm Admin Password
                </label>
                <input
                  id="jiyoo-admin-setup-confirm"
                  type={showPasscode ? 'text' : 'password'}
                  value={confirmPinInput}
                  onChange={(e) => {
                    setConfirmPinInput(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-sm font-mono text-stone-900 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/10 focus:bg-white transition-all"
                />
              </div>
              <button
                type="submit"
                disabled={isSigningIn}
                className="w-full bg-stone-900 hover:bg-black text-white py-3.5 px-4 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSigningIn ? 'Saving & Opening...' : 'Set Password & Open Console'}
              </button>
            </form>
          )}

          {/* SERVER-VERIFIED PASSWORD UNLOCK */}
          {authStep === 'PRIMARY_LOGIN' && (
            <form onSubmit={handlePasscodeLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="jiyoo-admin-password-input"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                >
                  Admin Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="jiyoo-admin-password-input"
                    type={showPasscode ? 'text' : 'password'}
                    value={ownerPinInput}
                    onChange={(e) => handlePasscodeChange(e.target.value)}
                    placeholder="Enter admin password"
                    disabled={lockoutSeconds > 0}
                    autoFocus
                    autoComplete="current-password"
                    className="w-full pl-10 pr-11 py-3 bg-stone-50 border border-stone-200 rounded-xl text-sm font-mono text-stone-900 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/10 focus:bg-white transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((prev) => !prev)}
                    aria-label={showPasscode ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 p-2 cursor-pointer"
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={isSigningIn || lockoutSeconds > 0}
                className="w-full bg-emerald-700 hover:bg-emerald-800 text-white py-3.5 px-4 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSigningIn ? 'Verifying...' : 'Open Admin Panel'}
              </button>
            </form>
          )}

          {/* STEP 2A: FIRST-TIME TOTP 2FA ENROLLMENT */}
          {authStep === 'ENROLL_2FA' && enrollmentData && (
            <form onSubmit={handleVerify2FAEnrollment} className="space-y-4">
              <div className="flex flex-col items-center p-4 bg-stone-50 border border-stone-200 rounded-xl">
                {enrollmentData.qrCodeDataUrl && (
                  <img
                    src={enrollmentData.qrCodeDataUrl}
                    alt="TOTP 2FA QR Code"
                    className="w-44 h-44 rounded-lg border border-stone-200 bg-white p-2 mb-3"
                  />
                )}
                <p className="text-[11px] text-stone-500 font-medium mb-1">
                  Manual Setup Key (Base32):
                </p>
                <div className="flex items-center gap-2 bg-white border border-stone-200 px-3 py-1.5 rounded-lg">
                  <code className="text-xs font-mono font-bold tracking-wider text-stone-800 select-all">
                    {enrollmentData.secret}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopyText(enrollmentData.secret, 'secret')}
                    className="text-stone-500 hover:text-stone-900 p-1 cursor-pointer"
                    title="Copy Secret Key"
                  >
                    {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-700 mb-1.5">
                  Enter 6-Digit Authenticator Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  disabled={lockoutSeconds > 0}
                  className="w-full text-center tracking-[0.5em] font-mono text-lg py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-stone-900 focus:outline-none focus:border-emerald-700"
                />
              </div>

              <button
                type="submit"
                disabled={isSigningIn || lockoutSeconds > 0 || totpCode.length !== 6}
                className="w-full bg-emerald-700 hover:bg-emerald-800 text-white py-3 px-4 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSigningIn ? 'Activating 2FA...' : 'Verify & Enable 2FA'}
              </button>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPreAuthToken('');
                    setEnrollmentData(null);
                    setAuthError('');
                    setAuthStep('PRIMARY_LOGIN');
                  }}
                  className="text-xs text-stone-500 hover:text-stone-800 cursor-pointer"
                >
                  Back to Password Login
                </button>
              </div>
            </form>
          )}

          {/* STEP 2B: TOTP OR BACKUP RECOVERY CODE CHALLENGE */}
          {authStep === 'VERIFY_2FA' && (
            <form onSubmit={handleVerify2FAChallenge} className="space-y-4">
              {!useRecoveryMode ? (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-700 mb-1.5">
                    6-Digit Authenticator Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    disabled={lockoutSeconds > 0}
                    className="w-full text-center tracking-[0.5em] font-mono text-lg py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-stone-900 focus:outline-none focus:border-emerald-700"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-700 mb-1.5">
                    Single-Use Backup Recovery Code
                  </label>
                  <input
                    type="text"
                    value={recoveryCodeInput}
                    onChange={(e) => setRecoveryCodeInput(e.target.value.toUpperCase())}
                    placeholder="XXXX-XXXX"
                    disabled={lockoutSeconds > 0}
                    className="w-full text-center tracking-widest font-mono text-base py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-stone-900 focus:outline-none focus:border-emerald-700"
                  />
                  <p className="text-[11px] text-stone-500 mt-1">
                    Remaining unused recovery codes: <span className="font-semibold tabular-nums">{remainingRecoveryCount}</span>
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={isSigningIn || lockoutSeconds > 0}
                className="w-full bg-stone-900 hover:bg-black text-white py-3 px-4 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSigningIn ? 'Verifying 2FA...' : 'Verify & Unlock Admin Panel'}
              </button>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setUseRecoveryMode((prev) => !prev);
                    setAuthError('');
                  }}
                  className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                >
                  {useRecoveryMode ? 'Use 6-digit Authenticator Code' : 'Use a Backup Recovery Code'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreAuthToken('');
                    setAuthError('');
                    setAuthStep('PRIMARY_LOGIN');
                  }}
                  className="text-xs text-stone-500 hover:text-stone-800 cursor-pointer"
                >
                  Switch Account
                </button>
              </div>
            </form>
          )}

          {/* STEP 2C: DISPLAY NEWLY ISSUED RECOVERY CODES AFTER ENROLLMENT */}
          {authStep === 'RECOVERY_CODES' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                <p className="font-bold">Save these 8 single-use recovery codes now.</p>
                <p className="mt-0.5 text-amber-800">
                  These plaintext codes are shown only once. Each code can be used once if your phone is unavailable.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 p-3.5 bg-stone-50 border border-stone-200 rounded-xl font-mono text-xs font-bold text-stone-800 text-center">
                {issuedRecoveryCodes.map((code) => (
                  <div key={code} className="py-1.5 px-2 bg-white border border-stone-200 rounded-lg select-all">
                    {code}
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyText(issuedRecoveryCodes.join('\n'), 'recovery')}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  {copiedRecovery ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                  {copiedRecovery ? 'Copied!' : 'Copy Codes'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadRecoveryCodes(issuedRecoveryCodes)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download .TXT
                </button>
              </div>

              <button
                type="button"
                onClick={() => setAuthStep('AUTHENTICATED')}
                className="w-full bg-emerald-700 hover:bg-emerald-800 text-white py-3 px-4 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
              >
                I Have Saved My Codes — Enter Console
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full mt-3.5 py-2.5 rounded-xl text-xs font-medium text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
          >
            Return to Storefront
          </button>
        </div>
      </div>
    );
  }

  const currentTabMeta = ALL_TABS.find((t) => t.id === activeTab) || ALL_TABS[0];
  const currentGroupMeta = NAV_GROUPS.find((g) => g.items.some((item) => item.id === activeTab));

  return (
    <div className="fixed inset-0 z-[100] bg-[#F8F7F4] flex overflow-hidden text-stone-900">
      {/* Desktop Sidebar */}
      <aside className="w-64 bg-white border-r border-stone-200/80 hidden md:flex flex-col h-full min-h-0 shrink-0">
        {/* Brand Header */}
        <div className="px-5 py-5 border-b border-stone-200/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-stone-900 flex items-center justify-center shrink-0">
              <span className="font-serif font-bold text-sm text-emerald-400">J</span>
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-serif font-bold text-stone-900 leading-tight truncate">
                JIYOO Admin
              </h1>
              <p className="text-[11px] text-stone-500 truncate">
                {verifiedEmail || securityStatus?.email || user?.email || 'Store Owner'}
              </p>
            </div>
          </div>
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-4 space-y-5 custom-scrollbar" aria-label="Admin Navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-400">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {group.items.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => navigateToTab(tab.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-stone-900 text-white shadow-2xs'
                          : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-400' : 'text-stone-400'}`} />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-stone-200/80 space-y-1.5 shrink-0 bg-stone-50/50">
          <button
            type="button"
            onClick={openSecurityModal}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-stone-700 hover:bg-white hover:text-stone-900 border border-transparent hover:border-stone-200 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Session &amp; Security</span>
          </button>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={handleAdminSignOut}
              title="Lock Admin Panel"
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-red-700 bg-white hover:bg-red-50 border border-stone-200 hover:border-red-200 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Lock</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-stone-700 bg-white hover:bg-stone-100 border border-stone-200 transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Storefront</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col h-full overflow-hidden w-full min-w-0">
        {/* Desktop Sticky Top Header */}
        <header className="hidden md:flex items-center justify-between h-14 px-8 bg-white border-b border-stone-200/80 shrink-0">
          <div className="flex items-center gap-1.5 text-xs text-stone-500">
            <span className="font-medium text-stone-400">{currentGroupMeta?.title || 'Console'}</span>
            <ChevronRight className="w-3.5 h-3.5 text-stone-300" />
            <span className="font-semibold text-stone-900">{currentTabMeta.label}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openSecurityModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>Security</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View Storefront</span>
            </button>
          </div>
        </header>

        {/* Mobile Header */}
        <header className="md:hidden bg-white border-b border-stone-200/80 px-4 py-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-stone-900 flex items-center justify-center shrink-0">
              <span className="font-serif font-bold text-sm text-emerald-400">J</span>
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-serif font-bold text-stone-900 leading-tight truncate">
                JIYOO Admin
              </h2>
              <p className="text-[11px] text-stone-500 truncate">{currentTabMeta.label}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={openSecurityModal}
              aria-label="Admin Security"
              className="w-10 h-10 flex items-center justify-center text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleAdminSignOut}
              aria-label="Lock Admin Panel"
              className="w-10 h-10 flex items-center justify-center text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Exit to Storefront"
              className="w-10 h-10 flex items-center justify-center text-stone-600 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Mobile Horizontal Tab Scroller */}
        <div className="md:hidden bg-white border-b border-stone-200/80 shrink-0 overflow-x-auto scrollbar-hide">
          <div className="flex flex-nowrap px-3 py-2 gap-1.5 w-max">
            {ALL_TABS.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => navigateToTab(t.id)}
                  className={`flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-100/80 text-stone-600 hover:bg-stone-200/70'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-emerald-400' : 'text-stone-400'}`} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Workspace Content */}
        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-[calc(2.5rem+env(safe-area-inset-bottom))] relative custom-scrollbar">
          <div className="max-w-7xl mx-auto">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
              >
                <Suspense
                  fallback={
                    <div className="space-y-4 py-4">
                      <div className="h-7 w-48 bg-stone-200/70 rounded-lg animate-pulse" />
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {[0, 1, 2, 3].map((i) => (
                          <div key={i} className="h-28 bg-white border border-stone-200/80 rounded-2xl animate-pulse" />
                        ))}
                      </div>
                      <div className="h-64 bg-white border border-stone-200/80 rounded-2xl animate-pulse" />
                    </div>
                  }
                >
                  {activeTab === 'dashboard' && <DashboardTab onNavigateTab={navigateToTab} />}
                  {activeTab === 'banners' && <BannersTab />}
                  {activeTab === 'products' && <ProductsTab />}
                  {activeTab === 'orders' && <OrdersTab />}
                  {activeTab === 'payments' && <PaymentsTab />}
                  {activeTab === 'users' && <UsersTab />}
                  {activeTab === 'categories' && <CategoriesTab />}
                  {activeTab === 'analytics' && <AnalyticsTab />}
                  {activeTab === 'audit' && <AuditLogTab />}
                  {activeTab === 'promotions' && <PromotionsTab />}
                  {activeTab === 'reviews' && <ReviewsTab />}
                  {activeTab === 'shipping' && <ShippingTab />}
                  {activeTab === 'delivery' && <DeliveryManagementTab />}
                  {activeTab === 'marketing' && <MarketingTab />}
                  {activeTab === 'settings' && <SettingsTab />}
                </Suspense>
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* Security & Session Modal */}
      {showSecurityModal && (
        <div className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl border border-stone-200 shadow-2xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-200 pb-4 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-stone-900 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-serif font-bold text-stone-900">
                    Admin Session &amp; Security
                  </h3>
                  <p className="text-xs text-stone-500">
                    {verifiedEmail || securityStatus?.email || user?.email || 'Store Owner'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSecurityModal(false)}
                aria-label="Close modal"
                className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-stone-100 text-stone-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Active Session Status */}
              <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-stone-900 uppercase tracking-wider text-[11px]">
                    Active Session
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-700">
                    {securityStatus?.totpEnabled ? '2FA Verified' : 'Password Verified'}
                  </span>
                </div>
                <p className="text-stone-600">
                  Access Mode:{' '}
                  <span className="font-semibold text-stone-900">
                    {securityStatus?.totpEnabled
                      ? 'Password + Authenticator 2FA'
                      : 'Permanent Admin Password'}
                  </span>
                </p>
                {securityStatus?.sessionExpiresAt && (
                  <p className="text-stone-600">
                    Session Expires:{' '}
                    <span className="font-mono text-stone-900 tabular-nums">
                      {new Date(securityStatus.sessionExpiresAt).toLocaleString()}
                    </span>
                  </p>
                )}
              </div>

              {/* Rate Limiting & Lockout Policy */}
              <div className="p-4 bg-white border border-stone-200 rounded-xl space-y-2">
                <p className="font-semibold text-stone-900 uppercase tracking-wider text-[11px]">
                  Protection Policy
                </p>
                <div className="space-y-1.5 text-stone-600">
                  <div className="flex justify-between gap-4">
                    <span>Auth Rate Limit</span>
                    <span className="font-medium text-stone-900 text-right">
                      {securityStatus?.securityPolicy?.authRateLimit || '8 req / 15 min per IP'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span>Admin API Limit</span>
                    <span className="font-medium text-stone-900 text-right">
                      {securityStatus?.securityPolicy?.apiRateLimit || '120 req / 5 min per IP'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span>Brute-Force Lockout</span>
                    <span className="font-medium text-stone-900 text-right">
                      {securityStatus?.securityPolicy?.bruteForceLockout || '5 failed attempts / 15 min'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Only show 2FA recovery regeneration if TOTP 2FA is actually enrolled */}
              {securityStatus?.totpEnabled && (
                <form onSubmit={handleRegenerateRecoveryCodes} className="p-4 border border-stone-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-stone-900 uppercase tracking-wider text-[11px]">
                      Regenerate 2FA Backup Recovery Codes
                    </p>
                    <RefreshCw className="w-4 h-4 text-stone-400" />
                  </div>
                  <p className="text-stone-500">
                    Enter a fresh 6-digit TOTP code from your authenticator app to invalidate old backup codes and issue 8 new codes.
                  </p>
                  {regenError && <p className="text-red-600 font-medium">{regenError}</p>}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={regenTotpCode}
                      onChange={(e) => setRegenTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6-digit TOTP"
                      className="flex-1 px-3 py-2 bg-stone-50 border border-stone-300 rounded-lg font-mono text-center tracking-widest text-sm"
                    />
                    <button
                      type="submit"
                      disabled={isRegeneratingCodes || regenTotpCode.length !== 6}
                      className="px-4 py-2 bg-stone-900 hover:bg-black text-white rounded-lg font-semibold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                    >
                      {isRegeneratingCodes ? 'Generating...' : 'Regenerate'}
                    </button>
                  </div>

                  {regeneratedCodes && (
                    <div className="pt-2 space-y-2">
                      <div className="grid grid-cols-2 gap-1.5 p-3 bg-amber-50 border border-amber-200 rounded-lg font-mono font-bold text-stone-900 text-center">
                        {regeneratedCodes.map((c) => (
                          <div key={c} className="py-1 bg-white rounded border border-amber-200 select-all">
                            {c}
                          </div>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyText(regeneratedCodes.join('\n'), 'recovery')}
                          className="flex-1 py-2 bg-stone-100 hover:bg-stone-200 rounded-lg font-semibold text-stone-800 cursor-pointer"
                        >
                          {copiedRecovery ? 'Copied!' : 'Copy Codes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadRecoveryCodes(regeneratedCodes)}
                          className="flex-1 py-2 bg-stone-100 hover:bg-stone-200 rounded-lg font-semibold text-stone-800 cursor-pointer"
                        >
                          Download .TXT
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              )}

              <div className="flex justify-between items-center pt-2">
                <button
                  type="button"
                  onClick={handleAdminSignOut}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Lock &amp; Sign Out
                </button>
                <button
                  type="button"
                  onClick={() => setShowSecurityModal(false)}
                  className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

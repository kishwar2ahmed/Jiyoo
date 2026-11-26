import { AuthUser } from '../types';
import { OWNER_ADMIN_EMAILS } from './adminAuth';
import { fetchJsonWithProxyRetry } from './apiFetch';

const LEGACY_CUSTOMER_SESSION_STORAGE_KEY = 'jiyoo_customer_session_v1';

export interface CustomerSessionPayload {
  token: string;
  user: AuthUser;
  expiresAt: string;
}

// Hold custom customer bearer tokens strictly in JavaScript memory (never in localStorage/sessionStorage).
// Persistence across page reloads is backed by the server's HttpOnly SameSite=Lax session cookie.
let activeCustomerSession: CustomerSessionPayload | null = null;

function purgeLegacyCustomerStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(LEGACY_CUSTOMER_SESSION_STORAGE_KEY);
    sessionStorage.removeItem(LEGACY_CUSTOMER_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

purgeLegacyCustomerStorage();

export function getStoredCustomerSession(): CustomerSessionPayload | null {
  if (!activeCustomerSession) return null;
  if (
    !activeCustomerSession.token ||
    !activeCustomerSession.user?.id ||
    !activeCustomerSession.user?.email
  ) {
    activeCustomerSession = null;
    return null;
  }
  if (
    activeCustomerSession.expiresAt &&
    Date.now() > new Date(activeCustomerSession.expiresAt).getTime()
  ) {
    clearStoredCustomerSession();
    return null;
  }
  return activeCustomerSession;
}

export function saveStoredCustomerSession(
  payload: CustomerSessionPayload,
  _rememberMe = true
): void {
  activeCustomerSession = payload;
  purgeLegacyCustomerStorage();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('jiyoo-customer-auth-changed', { detail: payload.user }));
  }
}

export function updateStoredCustomerUser(patch: Partial<AuthUser>): AuthUser | null {
  const current = getStoredCustomerSession();
  if (!current) return null;
  const nextUser: AuthUser = {
    ...current.user,
    ...patch,
    ...(patch.name ? { displayName: patch.name } : {}),
  };
  saveStoredCustomerSession({
    ...current,
    user: nextUser,
  });
  return nextUser;
}

export function clearStoredCustomerSession(): void {
  activeCustomerSession = null;
  purgeLegacyCustomerStorage();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('jiyoo-customer-auth-changed', { detail: null }));
  }
}

function buildAuthUserFromServerPayload(rawUser: any, fallbackName?: string): AuthUser {
  const emailLower = String(rawUser?.email || '').trim().toLowerCase();
  const isAdmin = Boolean(rawUser?.admin || OWNER_ADMIN_EMAILS.has(emailLower));
  const resolvedName = String(
    rawUser?.name || fallbackName || emailLower.split('@')[0] || 'Customer'
  );
  return {
    id: String(rawUser.id),
    email: emailLower,
    name: resolvedName,
    displayName: resolvedName,
    ...(rawUser?.phone ? { phone: String(rawUser.phone) } : {}),
    ...(rawUser?.address ? { address: String(rawUser.address) } : {}),
    ...(rawUser?.pincode ? { pincode: String(rawUser.pincode) } : {}),
    ...(rawUser?.picture ? { picture: String(rawUser.picture) } : {}),
    role: isAdmin ? 'admin' : 'customer',
    admin: isAdmin,
  };
}

export async function restoreServerCustomerSession(): Promise<AuthUser | null> {
  const existing = getStoredCustomerSession();
  if (existing?.user) return existing.user;
  try {
    const { res, data } = await fetchJsonWithProxyRetry('/api/customer-auth/session', {
      method: 'GET',
      credentials: 'same-origin',
    });
    if (res.ok && data?.success && data?.authenticated && data?.user && data?.token) {
      const authUser = buildAuthUserFromServerPayload(data.user);
      saveStoredCustomerSession({
        token: String(data.token),
        user: authUser,
        expiresAt:
          data.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      });
      return authUser;
    }
  } catch {
    // ignore offline/network errors
  }
  return null;
}

export async function serverCustomerSignOut(): Promise<void> {
  clearStoredCustomerSession();
  try {
    await fetchJsonWithProxyRetry('/api/customer-auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    });
  } catch {
    // ignore network errors on logout
  }
}

export async function serverCustomerSignUp(
  name: string,
  email: string,
  password: string,
  rememberMe = true
): Promise<{ success: boolean; user?: AuthUser; error?: string }> {
  try {
    const { res, data } = await fetchJsonWithProxyRetry('/api/customer-auth/signup', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim(), email: email.trim(), password, rememberMe }),
    });
    if (res.ok && data?.success && data?.user && data?.token) {
      const authUser = buildAuthUserFromServerPayload(data.user, name.trim());
      saveStoredCustomerSession(
        {
          token: String(data.token),
          user: authUser,
          expiresAt:
            data.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        },
        rememberMe
      );
      return { success: true, user: authUser };
    }
    return {
      success: false,
      error: data?.error || 'Could not create account.',
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error while creating account.',
    };
  }
}

export async function serverCustomerSignIn(
  email: string,
  password: string,
  rememberMe = true
): Promise<{ success: boolean; user?: AuthUser; error?: string }> {
  try {
    const { res, data } = await fetchJsonWithProxyRetry('/api/customer-auth/signin', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password, rememberMe }),
    });
    if (res.ok && data?.success && data?.user && data?.token) {
      const authUser = buildAuthUserFromServerPayload(data.user);
      saveStoredCustomerSession(
        {
          token: String(data.token),
          user: authUser,
          expiresAt:
            data.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        },
        rememberMe
      );
      return { success: true, user: authUser };
    }
    return {
      success: false,
      error: data?.error || 'Invalid email or password.',
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error while signing in.',
    };
  }
}

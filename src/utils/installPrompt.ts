import { useState, useEffect, useCallback } from 'react';

export const OPEN_INSTALL_MODAL_EVENT = 'jiyoo-open-install-modal';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export type InstallPlatformTab = 'android' | 'ios' | 'desktop';

export interface InstallEnvironment {
  os: 'android' | 'ios' | 'macos' | 'windows' | 'linux' | 'other';
  browser: 'chrome' | 'edge' | 'samsung' | 'safari' | 'firefox' | 'opera' | 'in-app' | 'other';
  isIOS: boolean;
  isAndroid: boolean;
  isInAppBrowser: boolean;
  isEmbeddedIframe: boolean;
  recommendedTab: InstallPlatformTab;
  inAppName: string | null;
}

declare global {
  interface Window {
    __jiyooDeferredPrompt?: BeforeInstallPromptEvent | null;
  }
}

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}

function hydrateEarlyPrompt() {
  if (typeof window !== 'undefined' && !deferredInstallPrompt && window.__jiyooDeferredPrompt) {
    deferredInstallPrompt = window.__jiyooDeferredPrompt;
    window.__jiyooDeferredPrompt = null;
  }
}

if (typeof window !== 'undefined') {
  hydrateEarlyPrompt();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredInstallPrompt = e as BeforeInstallPromptEvent;
    window.__jiyooDeferredPrompt = null;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    window.__jiyooDeferredPrompt = null;
    notifyListeners();
  });

  try {
    const media = window.matchMedia('(display-mode: standalone)');
    const onDisplayChange = () => notifyListeners();
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onDisplayChange);
    }
  } catch {
    // ignore matchMedia errors
  }
}

export function detectInstallEnvironment(
  uaInput?: string,
  platformInput?: string,
  maxTouchPointsInput?: number,
  isIframeInput?: boolean
): InstallEnvironment {
  const ua =
    uaInput ??
    (typeof navigator !== 'undefined' ? navigator.userAgent || '' : '');
  const platform =
    platformInput ??
    (typeof navigator !== 'undefined' ? navigator.platform || '' : '');
  const maxTouchPoints =
    maxTouchPointsInput ??
    (typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0);

  const isEmbeddedIframe =
    isIframeInput ??
    (() => {
      if (typeof window === 'undefined') return false;
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (platform === 'MacIntel' && maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isMacOS = !isIOS && /Macintosh|Mac OS X/i.test(ua);
  const isWindows = /Windows/i.test(ua);
  const isLinux = !isAndroid && /Linux/i.test(ua);

  const os: InstallEnvironment['os'] = isIOS
    ? 'ios'
    : isAndroid
    ? 'android'
    : isMacOS
    ? 'macos'
    : isWindows
    ? 'windows'
    : isLinux
    ? 'linux'
    : 'other';

  let inAppName: string | null = null;
  if (/WhatsApp/i.test(ua)) inAppName = 'WhatsApp';
  else if (/Instagram/i.test(ua)) inAppName = 'Instagram';
  else if (/FBAN|FBAV|FB_IAB/i.test(ua)) inAppName = 'Facebook';
  else if (/LinkedInApp/i.test(ua)) inAppName = 'LinkedIn';
  else if (/Line\//i.test(ua)) inAppName = 'LINE';
  else if (/Snapchat/i.test(ua)) inAppName = 'Snapchat';
  else if (/\bwv\b|; wv\)/i.test(ua)) inAppName = 'in-app browser';

  const isInAppBrowser = Boolean(inAppName);

  let browser: InstallEnvironment['browser'] = 'other';
  if (isInAppBrowser) {
    browser = 'in-app';
  } else if (/SamsungBrowser/i.test(ua)) {
    browser = 'samsung';
  } else if (/EdgA|EdgiOS|Edg\//i.test(ua)) {
    browser = 'edge';
  } else if (/OPR\/|Opera/i.test(ua)) {
    browser = 'opera';
  } else if (/FxiOS|Firefox/i.test(ua)) {
    browser = 'firefox';
  } else if (/CriOS|Chrome/i.test(ua)) {
    browser = 'chrome';
  } else if (/Safari/i.test(ua)) {
    browser = 'safari';
  }

  const recommendedTab: InstallPlatformTab = isIOS
    ? 'ios'
    : isAndroid
    ? 'android'
    : 'desktop';

  return {
    os,
    browser,
    isIOS,
    isAndroid,
    isInAppBrowser,
    isEmbeddedIframe,
    recommendedTab,
    inAppName,
  };
}

export function buildAndroidChromeIntentUrl(currentUrl: string): string {
  try {
    const parsed = new URL(currentUrl);
    const scheme = parsed.protocol.replace(':', '') || 'https';
    const pathWithQuery = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
    return `intent://${pathWithQuery}#Intent;scheme=${scheme};package=com.android.chrome;end`;
  } catch {
    return currentUrl;
  }
}

export function canPromptInstall(): boolean {
  hydrateEarlyPrompt();
  return Boolean(deferredInstallPrompt);
}

export function isIOSDevice(): boolean {
  return detectInstallEnvironment().isIOS;
}

export function isAndroidDevice(): boolean {
  return detectInstallEnvironment().isAndroid;
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const isStandaloneMedia =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.matchMedia?.('(display-mode: window-controls-overlay)')?.matches ||
    window.matchMedia?.('(display-mode: minimal-ui)')?.matches;
  const isNavigatorStandalone = (window.navigator as any)?.standalone === true;
  return Boolean(isStandaloneMedia || isNavigatorStandalone);
}

export async function requestInstall(): Promise<boolean> {
  hydrateEarlyPrompt();
  if (!deferredInstallPrompt) return false;
  try {
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    window.__jiyooDeferredPrompt = null;
    notifyListeners();
    return choice.outcome === 'accepted';
  } catch {
    return false;
  }
}

export function useInstallPrompt() {
  const [canInstall, setCanInstall] = useState<boolean>(() => canPromptInstall());
  const [isStandalone, setIsStandalone] = useState<boolean>(() => isRunningStandalone());
  const [env] = useState<InstallEnvironment>(() => detectInstallEnvironment());

  useEffect(() => {
    const update = () => {
      setCanInstall(canPromptInstall());
      setIsStandalone(isRunningStandalone());
    };
    update();
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    hydrateEarlyPrompt();
    if (deferredInstallPrompt) {
      const accepted = await requestInstall();
      if (accepted) return true;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(OPEN_INSTALL_MODAL_EVENT));
    }
    return false;
  }, []);

  return {
    canInstall,
    isStandalone,
    isIOS: env.isIOS,
    env,
    triggerInstall,
  };
}

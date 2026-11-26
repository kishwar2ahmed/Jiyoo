import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Share,
  PlusSquare,
  MoreVertical,
  Monitor,
  Smartphone,
  Download,
  CheckCircle2,
  ExternalLink,
  Copy,
  Check,
  Compass,
} from "lucide-react";
import { useModalBackButton } from "../hooks/useModalBackButton";
import {
  useInstallPrompt,
  requestInstall,
  buildAndroidChromeIntentUrl,
  InstallPlatformTab,
} from "../../../utils/installPrompt";

interface InstallAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  isIOS?: boolean;
}

export function InstallAppModal({ isOpen, onClose, isIOS }: InstallAppModalProps) {
  useModalBackButton(isOpen, onClose);
  const { canInstall, isStandalone, env } = useInstallPrompt();

  const [activeTab, setActiveTab] = useState<InstallPlatformTab>(() =>
    isIOS ? "ios" : env.recommendedTab
  );
  const [installedNow, setInstalledNow] = useState<boolean>(isStandalone);
  const [isPrompting, setIsPrompting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(isIOS ? "ios" : env.recommendedTab);
      setInstalledNow(isStandalone);
    }
  }, [isOpen, isIOS, env.recommendedTab, isStandalone]);

  useEffect(() => {
    if (isStandalone) {
      setInstalledNow(true);
    }
  }, [isStandalone]);

  const handleDirectNativeInstall = async () => {
    setIsPrompting(true);
    try {
      const accepted = await requestInstall();
      if (accepted) {
        setInstalledNow(true);
        setTimeout(() => onClose(), 1200);
      }
    } finally {
      setIsPrompting(false);
    }
  };

  const currentUrl =
    typeof window !== "undefined" ? window.location.href : "https://jiyoo.app";
  const androidChromeIntent = buildAndroidChromeIntentUrl(currentUrl);

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(currentUrl);
      } else {
        const input = document.createElement("input");
        input.value = currentUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const deviceSummaryLabel = env.isInAppBrowser
    ? `Opened in ${env.inAppName || "in-app browser"}`
    : env.isIOS
    ? env.browser === "safari"
      ? "iPhone / iPad · Safari"
      : "iPhone / iPad"
    : env.isAndroid
    ? env.browser === "samsung"
      ? "Android · Samsung Internet"
      : env.browser === "firefox"
      ? "Android · Firefox"
      : "Android · Chrome / Edge"
    : env.os === "macos"
    ? env.browser === "safari"
      ? "Mac · Safari"
      : "Mac · Desktop Browser"
    : "Desktop · Windows / Linux";

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="jiyoo-install-modal-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#141210]/65 backdrop-blur-xs"
          />

          {/* Sheet / Dialog Surface */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 24 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full sm:max-w-[470px] bg-[#FAF9F5] text-[#1C1917] rounded-t-[26px] sm:rounded-[24px] border border-[#E2DDD2] shadow-[0_28px_70px_-12px_rgba(20,18,16,0.38)] overflow-hidden max-h-[92dvh] flex flex-col"
          >
            {/* Top Architectural Hairline Accent */}
            <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#C5A880] to-transparent opacity-80 shrink-0" />

            {/* Header */}
            <div className="px-5 sm:px-7 pt-5 sm:pt-6 pb-4 border-b border-[#EAE5DA] flex items-start justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-[#FBF8EF] border border-[#E2DDD2] shadow-2xs flex items-center justify-center p-1.5 shrink-0">
                  <img
                    src="/jiyoo.logo.jpeg"
                    alt="JIYOO"
                    className="w-full h-full object-contain rounded-lg"
                  />
                </div>
                <div className="min-w-0">
                  <span className="block font-sans text-[10px] uppercase tracking-[0.2em] text-[#8F6B38] font-semibold">
                    {deviceSummaryLabel}
                  </span>
                  <h2
                    id="jiyoo-install-modal-title"
                    className="font-serif-luxury text-xl sm:text-2xl font-semibold text-[#1C1917] leading-tight mt-0.5"
                  >
                    Install JIYOO App
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close install dialog"
                className="p-2 -mr-1 -mt-1 text-[#78716C] hover:text-[#1C1917] hover:bg-[#EFECE4] rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>

            {/* Body */}
            <div className="px-5 sm:px-7 py-5 overflow-y-auto space-y-4">
              {installedNow ? (
                <div className="p-4 rounded-xl bg-[#F2EFE8] border border-[#DDD6C7] flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#2E5A36] shrink-0" />
                  <div className="text-xs sm:text-sm text-[#1C1917]">
                    <p className="font-semibold">JIYOO App is installed on your device.</p>
                    <p className="text-[#57534E] mt-0.5">
                      Open JIYOO anytime straight from your Home Screen, App Drawer, Dock, or Desktop.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Direct 1-Tap Native Install CTA whenever Chromium/Edge/Samsung deferredPrompt is ready */}
                  {canInstall && (
                    <div className="p-4 rounded-xl bg-[#1C1917] text-[#FAF9F5] border border-[#C5A880]/60 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="block text-[10px] uppercase tracking-[0.18em] text-[#E5C99B] font-semibold">
                          1-Tap Direct Install Ready
                        </span>
                        <p className="text-xs sm:text-sm text-[#E7E3DA] mt-0.5">
                          Add the standalone JIYOO app to your device right now.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isPrompting}
                        onClick={handleDirectNativeInstall}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#FAF9F5] hover:bg-white text-[#1C1917] text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0 disabled:opacity-60"
                      >
                        <Download className="w-3.5 h-3.5" strokeWidth={2.2} />
                        <span>{isPrompting ? "Opening..." : "Install Now"}</span>
                      </button>
                    </div>
                  )}

                  {/* In-App Browser Helper (WhatsApp, Instagram, Facebook, WebView) */}
                  {env.isInAppBrowser && !canInstall && (
                    <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200 space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <Compass className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
                        <p className="text-xs text-amber-950 leading-relaxed">
                          <strong className="font-semibold">
                            {env.inAppName || "This in-app browser"} blocks direct app installs.
                          </strong>{" "}
                          Open JIYOO in {env.isIOS ? "Safari" : "Chrome"} to install it in one tap:
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {env.isAndroid && (
                          <a
                            href={androidChromeIntent}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1C1917] text-[#FAF9F5] text-xs font-semibold hover:bg-black transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open in Chrome</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={handleCopyLink}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-amber-300 text-amber-950 text-xs font-semibold hover:bg-amber-100/60 transition-colors cursor-pointer"
                        >
                          {copiedLink ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                              <span>Link Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy App Link</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Embedded Preview Frame Helper */}
                  {env.isEmbeddedIframe && !canInstall && (
                    <div className="p-3.5 rounded-xl bg-[#F4F1EA] border border-[#DFD9CC] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <p className="text-[11px] sm:text-xs text-[#57534E] leading-snug">
                        Browsers disable direct installation inside preview frames. Open in a full
                        browser tab to install in 1 tap:
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={currentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1C1917] text-[#FAF9F5] text-[11px] font-semibold whitespace-nowrap hover:bg-black transition-colors"
                        >
                          <span>Open Full Tab</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={handleCopyLink}
                          aria-label="Copy app link"
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-white border border-[#DCD6CA] text-[#1C1917] text-[11px] font-semibold hover:bg-[#FAF9F5] transition-colors cursor-pointer"
                        >
                          {copiedLink ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedLink ? "Copied" : "Copy"}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Platform Switcher: Android | iPhone & iPad | Desktop (Mac & PC) */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#78716C]">
                        Install Guide by Device
                      </span>
                      <span className="text-[11px] text-[#8F6B38] font-medium">
                        Instant · No App Store needed
                      </span>
                    </div>

                    <div
                      role="tablist"
                      aria-label="Device platform"
                      className="grid grid-cols-3 p-1 rounded-xl bg-[#EFECE4] border border-[#E2DDD2]"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === "android"}
                        onClick={() => setActiveTab("android")}
                        className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                          activeTab === "android"
                            ? "bg-[#1C1917] text-[#FAF9F5] shadow-2xs"
                            : "text-[#57534E] hover:text-[#1C1917]"
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />
                        <span>Android</span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === "ios"}
                        onClick={() => setActiveTab("ios")}
                        className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                          activeTab === "ios"
                            ? "bg-[#1C1917] text-[#FAF9F5] shadow-2xs"
                            : "text-[#57534E] hover:text-[#1C1917]"
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />
                        <span>iPhone / iPad</span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === "desktop"}
                        onClick={() => setActiveTab("desktop")}
                        className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                          activeTab === "desktop"
                            ? "bg-[#1C1917] text-[#FAF9F5] shadow-2xs"
                            : "text-[#57534E] hover:text-[#1C1917]"
                        }`}
                      >
                        <Monitor className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />
                        <span>Desktop</span>
                      </button>
                    </div>
                  </div>

                  {/* Step-by-Step Instructions Ledger */}
                  {activeTab === "android" && (
                    <div className="space-y-2.5" role="tabpanel">
                      <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white border border-[#E7E3DA]">
                        <span className="font-mono text-xs font-bold text-[#8F6B38] pt-0.5 shrink-0">
                          01
                        </span>
                        <div className="text-xs sm:text-[13px] text-[#292524] leading-relaxed">
                          Tap the browser menu icon{" "}
                          <span className="inline-flex items-center justify-center px-1.5 py-0.5 mx-0.5 rounded bg-[#F4F1EA] border border-[#DCD6CA] text-[#1C1917] align-middle">
                            <MoreVertical className="w-3.5 h-3.5" strokeWidth={2} />
                          </span>{" "}
                          in Chrome, Edge, Samsung Internet, or Firefox.
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white border border-[#E7E3DA]">
                        <span className="font-mono text-xs font-bold text-[#8F6B38] pt-0.5 shrink-0">
                          02
                        </span>
                        <div className="text-xs sm:text-[13px] text-[#292524] leading-relaxed">
                          Select{" "}
                          <strong className="font-semibold text-[#1C1917]">
                            Install app
                          </strong>{" "}
                          or{" "}
                          <strong className="font-semibold text-[#1C1917]">
                            Add to Home screen
                          </strong>
                          .
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white border border-[#E7E3DA]">
                        <span className="font-mono text-xs font-bold text-[#8F6B38] pt-0.5 shrink-0">
                          03
                        </span>
                        <div className="text-xs sm:text-[13px] text-[#292524] leading-relaxed">
                          Tap{" "}
                          <strong className="font-semibold text-[#1C1917]">Install</strong>{" "}
                          to add the JIYOO app directly to your home screen and app drawer.
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTab === "ios" && (
                    <div className="space-y-2.5" role="tabpanel">
                      <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white border border-[#E7E3DA]">
                        <span className="font-mono text-xs font-bold text-[#8F6B38] pt-0.5 shrink-0">
                          01
                        </span>
                        <div className="text-xs sm:text-[13px] text-[#292524] leading-relaxed">
                          In Safari (or Chrome on iOS 16.4+), tap the{" "}
                          <strong className="font-semibold text-[#1C1917]">Share</strong>{" "}
                          icon{" "}
                          <span className="inline-flex items-center justify-center px-1.5 py-0.5 mx-0.5 rounded bg-[#F4F1EA] border border-[#DCD6CA] text-[#1C1917] align-middle">
                            <Share className="w-3.5 h-3.5" strokeWidth={2} />
                          </span>{" "}
                          on the bottom or top bar.
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white border border-[#E7E3DA]">
                        <span className="font-mono text-xs font-bold text-[#8F6B38] pt-0.5 shrink-0">
                          02
                        </span>
                        <div className="text-xs sm:text-[13px] text-[#292524] leading-relaxed">
                          Scroll down the share sheet and tap{" "}
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded bg-[#F4F1EA] border border-[#DCD6CA] font-semibold text-[#1C1917] align-middle">
                            <span>Add to Home Screen</span>
                            <PlusSquare className="w-3.5 h-3.5" strokeWidth={2} />
                          </span>
                          .
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white border border-[#E7E3DA]">
                        <span className="font-mono text-xs font-bold text-[#8F6B38] pt-0.5 shrink-0">
                          03
                        </span>
                        <div className="text-xs sm:text-[13px] text-[#292524] leading-relaxed">
                          Tap{" "}
                          <strong className="font-semibold text-[#1C1917]">Add</strong> in
                          the top-right corner to install JIYOO on your Home Screen.
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTab === "desktop" && (
                    <div className="space-y-2.5" role="tabpanel">
                      <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white border border-[#E7E3DA]">
                        <span className="font-mono text-xs font-bold text-[#8F6B38] pt-0.5 shrink-0">
                          01
                        </span>
                        <div className="text-xs sm:text-[13px] text-[#292524] leading-relaxed">
                          <strong className="font-semibold text-[#1C1917]">
                            Chrome, Edge &amp; Brave (Windows / Mac / Linux):
                          </strong>{" "}
                          Click the{" "}
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded bg-[#F4F1EA] border border-[#DCD6CA] font-semibold text-[#1C1917] align-middle">
                            <Monitor className="w-3 h-3" strokeWidth={2} />
                            <span>Install JIYOO</span>
                          </span>{" "}
                          icon on the right side of the address bar.
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white border border-[#E7E3DA]">
                        <span className="font-mono text-xs font-bold text-[#8F6B38] pt-0.5 shrink-0">
                          02
                        </span>
                        <div className="text-xs sm:text-[13px] text-[#292524] leading-relaxed">
                          <strong className="font-semibold text-[#1C1917]">
                            From Browser Menu:
                          </strong>{" "}
                          Click{" "}
                          <span className="inline-flex items-center justify-center px-1 py-0.5 mx-0.5 rounded bg-[#F4F1EA] border border-[#DCD6CA] text-[#1C1917] align-middle">
                            <MoreVertical className="w-3 h-3" strokeWidth={2} />
                          </span>{" "}
                          →{" "}
                          <strong className="font-semibold text-[#1C1917]">
                            Cast, save, and share
                          </strong>{" "}
                          →{" "}
                          <strong className="font-semibold text-[#1C1917]">
                            Install page as app
                          </strong>
                          .
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white border border-[#E7E3DA]">
                        <span className="font-mono text-xs font-bold text-[#8F6B38] pt-0.5 shrink-0">
                          03
                        </span>
                        <div className="text-xs sm:text-[13px] text-[#292524] leading-relaxed">
                          <strong className="font-semibold text-[#1C1917]">
                            Safari on Mac:
                          </strong>{" "}
                          Click <strong className="font-semibold text-[#1C1917]">File</strong>{" "}
                          in the top menu bar →{" "}
                          <strong className="font-semibold text-[#1C1917]">
                            Add to Dock…
                          </strong>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer Action */}
            <div className="px-5 sm:px-7 py-4 bg-[#F4F1EA]/70 border-t border-[#EAE5DA] flex items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#57534E] hover:text-[#1C1917] transition-colors cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span className="text-emerald-800">App link copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy app link</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-lg bg-[#1C1917] hover:bg-black text-[#FAF9F5] text-xs font-semibold tracking-wide transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

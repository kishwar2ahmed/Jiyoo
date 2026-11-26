// Imported first and for its side effect: attaches the beforeinstallprompt
// listener immediately, since the event fires only once per page load and
// is missed if nothing has subscribed yet.
import "./utils/installPrompt";
import { formatErrorMessage } from "./utils/errorFormatter";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { ErrorBoundary } from "./features/core/components/ErrorBoundary";
import "./styles/index.css";

const CHUNK_RELOAD_GUARD_KEY = "jiyoo_chunk_reload_attempted";

function attemptSingleChunkRecovery(): boolean {
  try {
    if (sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY) === "1") {
      return false;
    }
    sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, "1");
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

// Handle global browser noise, cross-origin Script error., and Vite HMR websocket noise
if (typeof window !== "undefined") {
  // Clear chunk-recovery guard once the app boots cleanly
  try {
    sessionStorage.removeItem(CHUNK_RELOAD_GUARD_KEY);
  } catch {
    // ignore storage restrictions
  }

  const originalError = console.error;
  const originalWarn = console.warn;

  console.error = (...args: any[]) => {
    const msg = String(args[0] || "");
    const combined = args
      .map((a) => {
        if (a instanceof Error) return a.message;
        if (typeof a === "object" && a !== null) {
          try {
            return JSON.stringify(a);
          } catch {
            return String(a);
          }
        }
        return String(a);
      })
      .join(" ");

    if (
      msg.includes("failed to connect to websocket") ||
      msg.includes("WebSocket") ||
      msg.includes("websocket")
    ) {
      return;
    }

    // Format the error if it hasn't been formatted yet
    if (
      !combined.includes("What happened:") &&
      (combined.includes("Failed") ||
        combined.includes("Error") ||
        combined.includes("error") ||
        combined.includes("fail"))
    ) {
      originalError.call(console, formatErrorMessage(combined));
    } else {
      originalError.apply(console, args);
    }
  };

  console.warn = (...args: any[]) => {
    const msg = String(args[0] || "");
    if (
      msg.includes("failed to connect to websocket") ||
      msg.includes("WebSocket") ||
      msg.includes("websocket")
    ) {
      return;
    }
    originalWarn.apply(console, args);
  };

  window.addEventListener(
    "error",
    (event) => {
      const message = String(event.message || "");
      // Guard opaque cross-origin third-party "Script error." (no filename, line 0)
      const isOpaqueCrossOriginScriptError =
        message === "Script error." && !event.filename && event.lineno === 0;
      const isBenignResizeObserverNoise =
        message.includes("ResizeObserver loop completed with undelivered notifications") ||
        message.includes("ResizeObserver loop limit exceeded");

      if (isOpaqueCrossOriginScriptError || isBenignResizeObserverNoise) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }

      if (
        message.includes("Failed to fetch dynamically imported module") ||
        message.includes("Importing a module script failed") ||
        message.includes("ChunkLoadError")
      ) {
        event.preventDefault();
        attemptSingleChunkRecovery();
      }
    },
    true
  );

  window.addEventListener("unhandledrejection", (event) => {
    const reasonStr = String(event.reason?.message || event.reason || "");
    if (
      reasonStr.includes("WebSocket") ||
      reasonStr.includes("websocket") ||
      reasonStr.includes("failed to connect to websocket") ||
      reasonStr.includes("auth/invalid-api-key") ||
      reasonStr.includes("auth/admin-restricted-operation")
    ) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (
      reasonStr.includes("Failed to fetch dynamically imported module") ||
      reasonStr.includes("Importing a module script failed") ||
      reasonStr.includes("ChunkLoadError")
    ) {
      event.preventDefault();
      attemptSingleChunkRecovery();
    }
  });
}

// Register Service Worker so PWA installability (beforeinstallprompt) works on both Desktop & Mobile
if ("serviceWorker" in navigator) {
  const registerSw = () => {
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch(() => {
        // Ignore registration errors in restricted preview frames
      });
  };
  if (document.readyState === "complete") {
    registerSw();
  } else {
    window.addEventListener("load", registerSw, { once: true });
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);

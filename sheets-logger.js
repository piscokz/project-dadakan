/* ============================================================
   Piscok — Google Sheets Auto Access Logger (Non-Blocking)
   Dipakai di index.html, dashboard.html, dan nocturne-keys.html
   ============================================================ */

(() => {
  "use strict";

  // ------------------------------------------------------------
  // KONFIGURASI — Tempel URL Web App Google Apps Script di sini:
  // Contoh: "https://script.google.com/macros/s/AKfycb.../exec"
  // Biarkan kosong ("") jika belum diaktifkan (aman, 0 error).
  // ------------------------------------------------------------
  const DEFAULT_CONFIG = {
    endpointUrl:
      "https://script.google.com/macros/s/AKfycbxPct08xqV_rRQ42vtm4cK9o9eAsZgHMhmR2OAUvG02iNKweSFy1nDcIXOtfsCr92drTQ/exec",
    siteKey: "piscok-v1",
    ignoreWebdriver: true,
  };

  const SESSION_ID_KEY = "piscok_log_sid_v1";
  const ONCE_PREFIX = "piscok_log_once_v1:";

  function getConfig() {
    const override =
      window.PISCOK_SHEETS_CONFIG && typeof window.PISCOK_SHEETS_CONFIG === "object"
        ? window.PISCOK_SHEETS_CONFIG
        : null;
    return {
      endpointUrl:
        override && typeof override.endpointUrl === "string"
          ? override.endpointUrl.trim()
          : DEFAULT_CONFIG.endpointUrl.trim(),
      siteKey:
        override && typeof override.siteKey === "string" && override.siteKey.trim()
          ? override.siteKey.trim()
          : DEFAULT_CONFIG.siteKey,
      ignoreWebdriver:
        override && typeof override.ignoreWebdriver === "boolean"
          ? override.ignoreWebdriver
          : DEFAULT_CONFIG.ignoreWebdriver,
    };
  }

  function isEnabled() {
    const cfg = getConfig();
    if (!cfg.endpointUrl || !/^https?:\/\//i.test(cfg.endpointUrl)) return false;
    if (cfg.ignoreWebdriver) {
      try {
        if (navigator && navigator.webdriver) return false;
      } catch {
        // Abaikan jika properti dibatasi
      }
    }
    return true;
  }

  function resolvePageName() {
    try {
      const path = (window.location && window.location.pathname) || "/";
      const clean = path.split("/").filter(Boolean).pop() || "";
      if (clean.endsWith(".html")) return clean;
      return "index.html";
    } catch {
      return "index.html";
    }
  }

  function detectDeviceLabel() {
    try {
      const w = Math.round(window.innerWidth || 0);
      const h = Math.round(window.innerHeight || 0);
      const ua = (navigator && navigator.userAgent) || "";
      let kind = "Desktop";
      if (/Mobi|Android.*Mobile|iPhone|iPod/i.test(ua) || (w > 0 && w <= 640)) {
        kind = "Mobile";
      } else if (/iPad|Tablet|Android/i.test(ua) || (w > 640 && w <= 1024)) {
        kind = "Tablet";
      }
      return w > 0 && h > 0 ? `${kind} (${w}x${h})` : kind;
    } catch {
      return "Unknown";
    }
  }

  function getSessionId() {
    try {
      const existing = sessionStorage.getItem(SESSION_ID_KEY);
      if (existing) return existing;
      const rand = Math.random().toString(36).slice(2, 8);
      const stamp = Date.now().toString(36).slice(-4);
      const created = `s_${stamp}${rand}`;
      sessionStorage.setItem(SESSION_ID_KEY, created);
      return created;
    } catch {
      return `s_${Date.now().toString(36).slice(-6)}`;
    }
  }

  function hasSentOnce(pageName, eventName) {
    try {
      return sessionStorage.getItem(`${ONCE_PREFIX}${pageName}:${eventName}`) === "1";
    } catch {
      return false;
    }
  }

  function markSentOnce(pageName, eventName) {
    try {
      sessionStorage.setItem(`${ONCE_PREFIX}${pageName}:${eventName}`, "1");
    } catch {
      // Abaikan jika sessionStorage tidak tersedia
    }
  }

  let contextProvider = null;
  let activated = false;
  let summarySent = false;
  let visibleSinceMs = null;
  let accumulatedVisibleMs = 0;

  function setContextProvider(fn) {
    contextProvider = typeof fn === "function" ? fn : null;
  }

  function readContext() {
    if (!contextProvider) return {};
    try {
      const ctx = contextProvider();
      return ctx && typeof ctx === "object" ? ctx : {};
    } catch {
      return {};
    }
  }

  function getActiveDurationSec() {
    let total = accumulatedVisibleMs;
    if (visibleSinceMs !== null) {
      total += Math.max(0, Date.now() - visibleSinceMs);
    }
    return Math.max(0, Math.round(total / 1000));
  }

  function sendPayload(payload, useBeacon) {
    const cfg = getConfig();
    if (!isEnabled()) return false;

    const body = JSON.stringify({
      key: cfg.siteKey,
      sessionId: getSessionId(),
      page: resolvePageName(),
      device: detectDeviceLabel(),
      ...payload,
    });

    // Pakai Content-Type text/plain agar Google Apps Script tidak kena CORS preflight OPTIONS
    if (useBeacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      try {
        const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
        if (navigator.sendBeacon(cfg.endpointUrl, blob)) {
          return true;
        }
      } catch {
        // Fallback ke fetch di bawah
      }
    }

    if (typeof fetch === "function") {
      try {
        fetch(cfg.endpointUrl, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body,
          keepalive: true,
        }).catch(() => {});
        return true;
      } catch {
        return false;
      }
    }

    return false;
  }

  function track(eventName, overrides = {}, options = {}) {
    if (!eventName || typeof eventName !== "string") return false;
    if (!isEnabled()) return false;

    const pageName = resolvePageName();
    if (options && options.oncePerSession) {
      if (hasSentOnce(pageName, eventName)) return false;
      markSentOnce(pageName, eventName);
    }

    const ctx = readContext();
    const payload = {
      event: eventName,
      locationPreset: overrides.locationPreset ?? ctx.locationPreset ?? "",
      mood: overrides.mood ?? ctx.mood ?? "",
      track: overrides.track ?? ctx.track ?? "",
      extra: overrides.extra ?? ctx.extra ?? "",
    };
    if (typeof overrides.durationSec === "number" && Number.isFinite(overrides.durationSec)) {
      payload.durationSec = Math.max(0, Math.round(overrides.durationSec));
    }

    return sendPayload(payload, Boolean(options && options.useBeacon));
  }

  function sendSessionSummary() {
    if (!activated || summarySent) return;
    if (visibleSinceMs !== null) {
      accumulatedVisibleMs += Math.max(0, Date.now() - visibleSinceMs);
      visibleSinceMs = null;
    }
    summarySent = true;
    track(
      "session_summary",
      { durationSec: getActiveDurationSec() },
      { useBeacon: true }
    );
  }

  function onPageActivated() {
    if (activated) return;
    activated = true;
    summarySent = false;
    accumulatedVisibleMs = 0;
    visibleSinceMs = document.hidden ? null : Date.now();

    // Tunda 1 tick agar skrip halaman (live.js / rhythm.js) sempat mendaftarkan contextProvider
    setTimeout(() => {
      track("visit", {}, { oncePerSession: true });
    }, 60);
  }

  if (document.prerendering) {
    document.addEventListener("prerenderingchange", onPageActivated, { once: true });
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onPageActivated, { once: true });
  } else {
    onPageActivated();
  }

  document.addEventListener("visibilitychange", () => {
    if (!activated) return;
    if (document.hidden) {
      sendSessionSummary();
    } else if (visibleSinceMs === null) {
      visibleSinceMs = Date.now();
    }
  });

  window.addEventListener("pagehide", () => {
    sendSessionSummary();
  });

  window.addEventListener("pageshow", (e) => {
    if (e && e.persisted) {
      summarySent = false;
      accumulatedVisibleMs = 0;
      visibleSinceMs = document.hidden ? null : Date.now();
    }
  });

  window.PiscokLogger = {
    isEnabled,
    getSessionId,
    setContextProvider,
    track,
  };
})();

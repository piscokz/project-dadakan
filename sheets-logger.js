/* ============================================================
   Piscok — Google Sheets Auto Access Logger (Non-Blocking)
   Dipakai di index.html, dashboard.html, dan nocturne-keys.html
   ============================================================ */

(() => {
  "use strict";

  // ------------------------------------------------------------
  // KONFIGURASI — URL Cloudflare Worker Proxy (Opsi A) atau Web App Apps Script:
  // Worker akan meneruskan log secara paralel ke Telegram/Discord + Google Sheets.
  // Biarkan kosong ("") jika belum diaktifkan (aman, 0 error).
  // ------------------------------------------------------------
  const DEFAULT_CONFIG = {
    endpointUrl: "https://piscok-notify.fariyd001.workers.dev",
    siteKey: "piscok-v1",
    ignoreWebdriver: true,
  };

  const SESSION_ID_KEY = "piscok_log_sid_v1";
  const ONCE_PREFIX = "piscok_log_once_v1:";
  const VISIT_COUNT_KEY = "piscok_visit_count_v1";
  const VISIT_COUNTED_SESSION_KEY = "piscok_visit_counted_v1";
  const ENTRY_SOURCE_KEY = "piscok_entry_source_v1";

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
      const isIPadTouch = /Macintosh/i.test(ua) && navigator && navigator.maxTouchPoints > 1;
      let kind = "Desktop";
      if (/Mobi|Android.*Mobile|iPhone|iPod/i.test(ua) || (w > 0 && w <= 640)) {
        kind = "Mobile";
      } else if (isIPadTouch || /iPad|Tablet|Android/i.test(ua) || (w > 640 && w <= 1024)) {
        kind = "Tablet";
      }
      return w > 0 && h > 0 ? `${kind} (${w}x${h})` : kind;
    } catch {
      return "Unknown";
    }
  }

  function detectOsBrowser() {
    try {
      const ua = (navigator && navigator.userAgent) || "";
      const maxTouch = (navigator && navigator.maxTouchPoints) || 0;

      let os = "Unknown OS";
      if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && maxTouch > 1)) {
        os = "iPadOS";
      } else if (/iPhone|iPod/i.test(ua)) {
        os = "iOS";
      } else if (/Android/i.test(ua)) {
        os = "Android";
      } else if (/Windows/i.test(ua)) {
        os = "Windows";
      } else if (/Mac OS X|Macintosh/i.test(ua)) {
        os = "macOS";
      } else if (/CrOS/i.test(ua)) {
        os = "ChromeOS";
      } else if (/Linux/i.test(ua)) {
        os = "Linux";
      }

      let browser = "Browser";
      const isBrave = Boolean(
        navigator && navigator.brave && typeof navigator.brave.isBrave === "function"
      );
      if (isBrave) {
        browser = "Brave";
      } else if (/EdgA?|EdgiOS/i.test(ua)) {
        browser = "Edge";
      } else if (/OPR\/|Opera/i.test(ua)) {
        browser = "Opera";
      } else if (/SamsungBrowser\//i.test(ua)) {
        browser = "Samsung Internet";
      } else if (/UCBrowser\//i.test(ua)) {
        browser = "UC Browser";
      } else if (/Firefox\/|FxiOS\//i.test(ua)) {
        browser = "Firefox";
      } else if (/CriOS\//i.test(ua)) {
        browser = "Chrome";
      } else if (/Chrome\//i.test(ua)) {
        browser = "Chrome";
      } else if (/Safari\//i.test(ua)) {
        browser = "Safari";
      }

      return `${os} · ${browser}`;
    } catch {
      return "Unknown";
    }
  }

  function mapReferrerLabel(refUrl) {
    try {
      const parsed = new URL(refUrl);
      if (window.location && parsed.origin === window.location.origin) {
        return "";
      }
      const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
      if (host.includes("instagram.com")) return "Instagram";
      if (host.includes("whatsapp.com") || host === "wa.me") return "WhatsApp";
      if (host === "t.me" || host.includes("telegram.org")) return "Telegram";
      if (host === "t.co" || host.includes("twitter.com") || host === "x.com") return "X / Twitter";
      if (host.includes("facebook.com") || host === "fb.com" || host === "fb.me") return "Facebook";
      if (host.includes("tiktok.com")) return "TikTok";
      if (host.includes("youtube.com") || host === "youtu.be") return "YouTube";
      if (host.includes("google.")) return "Google";
      if (host.includes("github.com")) return "GitHub";
      if (host.includes("line.me")) return "LINE";
      return host.slice(0, 48);
    } catch {
      return "";
    }
  }

  function resolveEntrySource() {
    try {
      const saved = sessionStorage.getItem(ENTRY_SOURCE_KEY);
      if (saved) return saved;
    } catch {
      // Lanjut deteksi langsung
    }

    let source = "";
    try {
      const search = (window.location && window.location.search) || "";
      if (search && typeof URLSearchParams === "function") {
        const params = new URLSearchParams(search);
        const paramVal =
          params.get("utm_source") || params.get("from") || params.get("ref") || params.get("src");
        if (paramVal && paramVal.trim()) {
          source = `Link: ${paramVal.trim().slice(0, 40)}`;
        }
      }
    } catch {
      // Abaikan error parsing query
    }

    if (!source) {
      try {
        const ref = (document && document.referrer) || "";
        if (ref) {
          source = mapReferrerLabel(ref);
        }
      } catch {
        // Abaikan error referrer
      }
    }

    if (!source) source = "Langsung";

    try {
      sessionStorage.setItem(ENTRY_SOURCE_KEY, source);
    } catch {
      // Abaikan jika sessionStorage dibatasi
    }
    return source;
  }

  function getVisitCount() {
    let count = 1;
    try {
      const sessionCount = sessionStorage.getItem(VISIT_COUNTED_SESSION_KEY);
      if (sessionCount) {
        const parsed = parseInt(sessionCount, 10);
        if (Number.isFinite(parsed) && parsed >= 1) return parsed;
      }
      const prevRaw = localStorage.getItem(VISIT_COUNT_KEY);
      const prev = parseInt(prevRaw || "0", 10);
      count = Number.isFinite(prev) && prev >= 0 ? prev + 1 : 1;
      localStorage.setItem(VISIT_COUNT_KEY, String(count));
      sessionStorage.setItem(VISIT_COUNTED_SESSION_KEY, String(count));
    } catch {
      count = 1;
    }
    return count;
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
      visitCount: getVisitCount(),
      page: resolvePageName(),
      device: detectDeviceLabel(),
      osBrowser: detectOsBrowser(),
      source: resolveEntrySource(),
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

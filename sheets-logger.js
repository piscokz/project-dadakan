/* ============================================================
   Piscok — Notifikasi Akses Otomatis (Mode Hemat Jaringan)
   Kirim ringan & non-blocking ke Cloudflare Worker (Telegram/Discord):
   - visit       : maks 1x per sesi (ditunda saat browser idle)
   - pin_unlocked: maks 1x per sesi saat PIN 2404 terbuka
   - pomo_done   : saat sesi Pomodoro selesai
   - game_finished: saat lagu Nocturne Keys selesai
   - Otomatis nonaktif saat offline atau mode Hemat Data (saveData)
   ============================================================ */

(() => {
  "use strict";

  const DEFAULT_CONFIG = {
    endpointUrl: "https://piscok-notify.fariyd001.workers.dev",
    siteKey: "piscok-v1",
    ignoreWebdriver: true,
    visitDelayMs: 1500,
  };

  const SESSION_ID_KEY = "piscok_log_sid_v1";
  const ONCE_PREFIX = "piscok_log_once_v2:";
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
      visitDelayMs:
        override && typeof override.visitDelayMs === "number" && Number.isFinite(override.visitDelayMs)
          ? Math.max(0, override.visitDelayMs)
          : DEFAULT_CONFIG.visitDelayMs,
    };
  }

  function isNetworkRestricted() {
    try {
      if (typeof navigator === "undefined" || !navigator) return false;
      if (navigator.onLine === false) return true;
      if (navigator.connection && navigator.connection.saveData === true) return true;
    } catch {
      // Abaikan jika properti dibatasi
    }
    return false;
  }

  function isEnabled() {
    const cfg = getConfig();
    if (!cfg.endpointUrl || !/^https?:\/\//i.test(cfg.endpointUrl)) return false;
    if (isNetworkRestricted()) return false;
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

  function buildOnceKey(eventName, pageName, scope) {
    return scope === "page"
      ? `${ONCE_PREFIX}${pageName}:${eventName}`
      : `${ONCE_PREFIX}session:${eventName}`;
  }

  function hasSentOnce(eventName, pageName, scope) {
    try {
      return sessionStorage.getItem(buildOnceKey(eventName, pageName, scope)) === "1";
    } catch {
      return false;
    }
  }

  function markSentOnce(eventName, pageName, scope) {
    try {
      sessionStorage.setItem(buildOnceKey(eventName, pageName, scope), "1");
    } catch {
      // Abaikan jika sessionStorage tidak tersedia
    }
  }

  let contextProvider = null;
  let activated = false;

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

  function sendPayload(payload) {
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
      const scope = options.scope === "page" ? "page" : "session";
      if (hasSentOnce(eventName, pageName, scope)) return false;
      markSentOnce(eventName, pageName, scope);
    }

    const ctx = readContext();
    const payload = {
      event: eventName,
      locationPreset: overrides.locationPreset ?? ctx.locationPreset ?? "",
      mood: overrides.mood ?? ctx.mood ?? "",
      track: overrides.track ?? ctx.track ?? "",
      extra: overrides.extra ?? ctx.extra ?? "",
    };

    return sendPayload(payload);
  }

  function scheduleIdleVisit() {
    const cfg = getConfig();
    const dispatch = () => {
      if (document.hidden) return;
      track("visit", {}, { oncePerSession: true, scope: "session" });
    };

    // Tunda agar detik pertama 100% diprioritaskan untuk kanvas, cuaca & musik
    setTimeout(() => {
      if (document.hidden) return;
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(dispatch, { timeout: 2500 });
      } else {
        dispatch();
      }
    }, cfg.visitDelayMs);
  }

  function onPageActivated() {
    if (activated) return;
    activated = true;
    // Pastikan sumber masuk & visitCount terekam di sesi pertama meski belum kirim jaringan
    if (isEnabled()) {
      resolveEntrySource();
      scheduleIdleVisit();
    }
  }

  if (document.prerendering) {
    document.addEventListener("prerenderingchange", onPageActivated, { once: true });
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onPageActivated, { once: true });
  } else {
    onPageActivated();
  }

  window.PiscokLogger = {
    isEnabled,
    getSessionId,
    setContextProvider,
    track,
  };
})();

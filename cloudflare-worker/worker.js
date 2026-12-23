/**
 * ============================================================
 * Piscok — Cloudflare Worker (Notifikasi Mode Hemat + Cari Lagu YouTube)
 *
 * Endpoints:
 *   GET  / atau /health         -> status worker & readiness YOUTUBE_API_KEY
 *   POST /                      -> notifikasi akses ke Telegram / Discord (Mode Hemat)
 *   GET  /search?q=...&limit=6  -> cari lagu YouTube Data API v3 + Edge Cache 24 jam
 *
 * Secrets (Cloudflare Dashboard -> Settings -> Variables and Secrets):
 *   - TELEGRAM_BOT_TOKEN  (opsional)
 *   - TELEGRAM_CHAT_ID    (opsional)
 *   - DISCORD_WEBHOOK_URL (opsional)
 *   - YOUTUBE_API_KEY     (untuk fitur Cari Lagu YouTube)
 * ============================================================
 */

const ALLOWED_EVENTS = new Set([
  "visit",
  "pin_unlocked",
  "pomo_done",
  "game_finished",
]);

const DEFAULT_ALLOWED_ORIGINS = ["https://piscokz.github.io"];
const DEFAULT_NOTIFY_EVENTS = [
  "visit",
  "pin_unlocked",
  "pomo_done",
  "game_finished",
];

const BOT_UA_RE =
  /bot|crawl|spider|slurp|mediapartners|headless|lighthouse|pingdom|uptime|wget|curl|python-requests/i;

// Rate-limiter ringan per isolate
const rateBucket = new Map();
const searchHourlyBucket = new Map();
const MAX_BUCKET_ENTRIES = 500;
const SEARCH_CACHE_TTL_SEC = 86400; // 24 jam Edge Cache agar hemat kuota 100 pencarian/hari YouTube
const SEARCH_MAX_PER_IP_HOUR = 30;

function cleanStr(value, maxLen = 160) {
  let s = String(value == null ? "" : value).trim();
  if (s.length > maxLen) s = s.slice(0, maxLen);
  return s;
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function decodeHtmlEntities(value) {
  return String(value == null ? "" : value)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : "";
    });
}

function formatWibTime(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const get = (t) => (parts.find((p) => p.type === t) || {}).value || "00";
    return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")} WIB`;
  } catch {
    return date.toISOString();
  }
}

function parseCsvList(raw, fallback) {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  const items = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length ? items : fallback;
}

function isOriginAllowed(origin, env) {
  const allowed = parseCsvList(env && env.ALLOWED_ORIGINS, DEFAULT_ALLOWED_ORIGINS);
  if (!origin) {
    return String(env && env.ALLOW_NO_ORIGIN).toLowerCase() === "true";
  }
  return allowed.includes(origin);
}

function corsHeaders(origin, contentType = "text/plain;charset=utf-8", cacheControl = "no-store") {
  const headers = {
    "Content-Type": contentType,
    "Cache-Control": cacheControl,
    Vary: "Origin",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
  }
  return headers;
}

function jsonResponse(payload, status, origin, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders(origin, "application/json;charset=utf-8", "no-store"),
      ...extraHeaders,
    },
  });
}

function isRateLimited(key, windowMs = 12000) {
  const now = Date.now();
  const prev = rateBucket.get(key);
  if (prev && now - prev < windowMs) {
    return true;
  }
  if (rateBucket.size >= MAX_BUCKET_ENTRIES) {
    for (const [k, ts] of rateBucket.entries()) {
      if (now - ts >= windowMs) rateBucket.delete(k);
    }
    if (rateBucket.size >= MAX_BUCKET_ENTRIES) {
      const oldest = rateBucket.keys().next().value;
      if (oldest) rateBucket.delete(oldest);
    }
  }
  rateBucket.set(key, now);
  return false;
}

function isSearchHourlyLimited(ip) {
  const now = Date.now();
  const hourMs = 3600000;
  let entry = searchHourlyBucket.get(ip);
  if (!entry || now - entry.windowStart >= hourMs) {
    entry = { windowStart: now, count: 0 };
  }
  if (entry.count >= SEARCH_MAX_PER_IP_HOUR) {
    return true;
  }
  entry.count += 1;
  if (searchHourlyBucket.size >= MAX_BUCKET_ENTRIES && !searchHourlyBucket.has(ip)) {
    const oldest = searchHourlyBucket.keys().next().value;
    if (oldest) searchHourlyBucket.delete(oldest);
  }
  searchHourlyBucket.set(ip, entry);
  return false;
}

function getCfNetworkInfo(request) {
  const cf = request && request.cf;
  if (!cf || typeof cf !== "object") {
    return { city: "", geo: "", isp: "" };
  }
  const city = cleanStr(cf.city, 40);
  const region = cleanStr(cf.region, 40);
  const country = cleanStr(cf.country, 16);
  const geo = [city, region, country].filter(Boolean).join(", ");
  const isp = cleanStr(cf.asOrganization, 64);
  return { city, geo, isp };
}

function getEventMeta(eventName) {
  switch (eventName) {
    case "pin_unlocked":
      return { emoji: "🔓", label: "PIN Terbuka", color: 0xf4c47a };
    case "pomo_done":
      return { emoji: "🍅", label: "Pomodoro Selesai", color: 0xc084fc };
    case "game_finished":
      return { emoji: "🎹", label: "Nocturne Keys Selesai", color: 0x38bdf8 };
    case "visit":
    default:
      return { emoji: "✨", label: "Kunjungan Masuk", color: 0x2dd4bf };
  }
}

function buildTelegramHtml(info) {
  const meta = getEventMeta(info.event);
  const visitBadge = typeof info.visitCount === "number" ? ` (#${info.visitCount})` : "";
  const lines = [
    `${meta.emoji} <b>Piscok — ${escapeHtml(meta.label)}${escapeHtml(visitBadge)}</b>`,
    `🕒 <b>Waktu:</b> ${escapeHtml(info.timeWib)}`,
    `📄 <b>Halaman:</b> <code>${escapeHtml(info.page)}</code>`,
  ];
  if (typeof info.visitCount === "number") {
    lines.push(`🔁 <b>Kunjungan:</b> Ke-${info.visitCount}`);
  }
  if (info.source) {
    lines.push(`🔗 <b>Sumber Link:</b> ${escapeHtml(info.source)}`);
  }
  if (info.osBrowser) {
    lines.push(`💻 <b>OS / Browser:</b> ${escapeHtml(info.osBrowser)}`);
  }
  lines.push(`📱 <b>Perangkat:</b> ${escapeHtml(info.device || "-")}`);
  if (info.city) {
    lines.push(`🏙 <b>Kota:</b> ${escapeHtml(info.city)}`);
  }
  if (info.geo) {
    lines.push(`📍 <b>Wilayah:</b> ${escapeHtml(info.geo)}`);
  }
  if (info.isp) {
    lines.push(`🌐 <b>ISP:</b> ${escapeHtml(info.isp)}`);
  }
  if (info.locationPreset) {
    lines.push(`🌤 <b>Cuaca Preset:</b> ${escapeHtml(info.locationPreset)}`);
  }
  if (info.track || info.mood) {
    const music = [info.mood, info.track].filter(Boolean).join(" · ");
    lines.push(`🎵 <b>Musik:</b> ${escapeHtml(music)}`);
  }
  if (info.extra) {
    lines.push(`📝 <b>Info:</b> ${escapeHtml(info.extra)}`);
  }
  lines.push(`🆔 <code>${escapeHtml(info.sessionId)}</code>`);
  return lines.join("\n");
}

function buildDiscordPayload(info) {
  const meta = getEventMeta(info.event);
  const visitBadge = typeof info.visitCount === "number" ? ` (#${info.visitCount})` : "";
  const fields = [
    { name: "Halaman", value: `\`${info.page}\``, inline: true },
    { name: "Perangkat", value: info.device || "-", inline: true },
  ];
  if (typeof info.visitCount === "number") {
    fields.push({ name: "Kunjungan", value: `Ke-${info.visitCount}`, inline: true });
  }
  if (info.source) {
    fields.push({ name: "Sumber Link", value: info.source, inline: true });
  }
  if (info.osBrowser) {
    fields.push({ name: "OS / Browser", value: info.osBrowser, inline: true });
  }
  if (info.city) {
    fields.push({ name: "Kota", value: info.city, inline: true });
  }
  if (info.geo) {
    fields.push({ name: "Wilayah", value: info.geo, inline: true });
  }
  if (info.isp) {
    fields.push({ name: "ISP", value: info.isp, inline: true });
  }
  if (info.locationPreset) {
    fields.push({ name: "Cuaca Preset", value: info.locationPreset, inline: true });
  }
  if (info.track || info.mood) {
    const music = [info.mood, info.track].filter(Boolean).join(" · ");
    fields.push({ name: "Musik", value: music, inline: true });
  }
  if (info.extra) {
    fields.push({ name: "Info Tambahan", value: info.extra, inline: false });
  }

  return {
    embeds: [
      {
        title: `${meta.emoji} Piscok — ${meta.label}${visitBadge}`,
        color: meta.color,
        fields,
        footer: { text: `${info.timeWib} · Sesi ${info.sessionId}` },
      },
    ],
  };
}

async function sendTelegram(env, info) {
  const token = cleanStr(env && env.TELEGRAM_BOT_TOKEN, 120);
  const chatId = cleanStr(env && env.TELEGRAM_CHAT_ID, 64);
  if (!token || !chatId) return;

  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: buildTelegramHtml(info),
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  });
}

async function sendDiscord(env, info) {
  const webhookUrl = cleanStr(env && env.DISCORD_WEBHOOK_URL, 300);
  if (!webhookUrl) return;

  await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildDiscordPayload(info)),
  });
}

async function handleYouTubeSearch(request, env, ctx, url, origin) {
  if (!isOriginAllowed(origin, env)) {
    return jsonResponse({ ok: false, code: "FORBIDDEN", error: "Origin tidak diizinkan." }, 403, origin);
  }

  const ua = request.headers.get("User-Agent") || "";
  if (ua && BOT_UA_RE.test(ua)) {
    return jsonResponse({ ok: false, code: "BOT_BLOCKED", error: "Akses ditolak." }, 403, origin);
  }

  const rawQ = cleanStr(url.searchParams.get("q"), 80);
  const normQ = rawQ.replace(/\s+/g, " ").toLowerCase();
  if (normQ.length < 2) {
    return jsonResponse(
      { ok: false, code: "QUERY_TOO_SHORT", error: "Masukkan minimal 2 huruf untuk mencari lagu." },
      400,
      origin
    );
  }

  const limitRaw = parseInt(url.searchParams.get("limit") || "6", 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(8, Math.max(1, limitRaw)) : 6;

  // Cek Cloudflare Edge Cache terlebih dahulu (0 kuota YouTube!)
  const edgeCache = typeof caches !== "undefined" && caches && caches.default ? caches.default : null;
  const cacheReq = new Request(
    `https://piscok-yt-cache.internal/v1/search?q=${encodeURIComponent(normQ)}&limit=${limit}`
  );

  if (edgeCache) {
    try {
      const cachedRes = await edgeCache.match(cacheReq);
      if (cachedRes) {
        const cachedData = await cachedRes.json();
        return jsonResponse(
          { ...cachedData, cached: true },
          200,
          origin,
          {
            "Cache-Control": "public, max-age=3600",
            "X-Cache": "HIT",
          }
        );
      }
    } catch {
      // Lanjut fetch YouTube bila pembacaan cache gagal
    }
  }

  const apiKey = cleanStr(env && env.YOUTUBE_API_KEY, 120);
  if (!apiKey) {
    return jsonResponse(
      {
        ok: false,
        code: "NOT_CONFIGURED",
        error: "YOUTUBE_API_KEY belum diatur di Cloudflare Worker. Kamu tetap bisa menempel link YouTube langsung.",
      },
      503,
      origin
    );
  }

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (isRateLimited(`yt-burst:${ip}`, 1500) || isSearchHourlyLimited(ip)) {
    return jsonResponse(
      {
        ok: false,
        code: "RATE_LIMITED",
        error: "Terlalu banyak pencarian dalam waktu singkat. Coba sebentar lagi atau tempel link YouTube langsung.",
      },
      429,
      origin
    );
  }

  const ytUrl = new URL("https://www.googleapis.com/youtube/v3/search");
  ytUrl.searchParams.set("part", "snippet");
  ytUrl.searchParams.set("type", "video");
  ytUrl.searchParams.set("videoEmbeddable", "true");
  ytUrl.searchParams.set("safeSearch", "moderate");
  ytUrl.searchParams.set("maxResults", String(limit));
  ytUrl.searchParams.set("q", rawQ);
  ytUrl.searchParams.set("key", apiKey);

  let ytRes;
  try {
    ytRes = await fetch(ytUrl.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
    });
  } catch {
    return jsonResponse(
      { ok: false, code: "UPSTREAM_ERROR", error: "Gagal terhubung ke YouTube Search." },
      502,
      origin
    );
  }

  let ytJson = null;
  try {
    ytJson = await ytRes.json();
  } catch {
    ytJson = null;
  }

  if (!ytRes.ok) {
    const reason =
      ytJson &&
      ytJson.error &&
      Array.isArray(ytJson.error.errors) &&
      ytJson.error.errors[0] &&
      ytJson.error.errors[0].reason
        ? String(ytJson.error.errors[0].reason)
        : "";
    if (ytRes.status === 403 && /quota/i.test(reason)) {
      return jsonResponse(
        {
          ok: false,
          code: "QUOTA_EXCEEDED",
          error: "Kuota pencarian YouTube harian sedang penuh. Kamu tetap bisa menempel link YouTube langsung.",
        },
        429,
        origin
      );
    }
    return jsonResponse(
      {
        ok: false,
        code: "UPSTREAM_ERROR",
        error: "Pencarian YouTube sedang bermasalah. Coba lagi sebentar atau tempel link YouTube langsung.",
      },
      502,
      origin
    );
  }

  const rawItems = ytJson && Array.isArray(ytJson.items) ? ytJson.items : [];
  const items = rawItems
    .map((entry) => {
      const videoId = entry && entry.id && typeof entry.id.videoId === "string" ? entry.id.videoId.trim() : "";
      const snip = (entry && entry.snippet) || {};
      if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
      const thumbs = snip.thumbnails || {};
      const thumbnail =
        (thumbs.medium && thumbs.medium.url) ||
        (thumbs.default && thumbs.default.url) ||
        `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
      return {
        videoId,
        title: cleanStr(decodeHtmlEntities(snip.title || videoId), 120),
        channel: cleanStr(decodeHtmlEntities(snip.channelTitle || "YouTube"), 80),
        thumbnail,
      };
    })
    .filter(Boolean);

  const payload = { ok: true, cached: false, items };

  if (edgeCache && items.length > 0) {
    const cacheable = new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        "Content-Type": "application/json;charset=utf-8",
        "Cache-Control": `public, max-age=${SEARCH_CACHE_TTL_SEC}`,
      },
    });
    const cachePut = edgeCache.put(cacheReq, cacheable).catch(() => {});
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(cachePut);
    } else {
      await cachePut;
    }
  }

  return jsonResponse(payload, 200, origin, {
    "Cache-Control": "public, max-age=3600",
    "X-Cache": "MISS",
  });
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);

    // Health check ringan via GET
    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
      return new Response(
        JSON.stringify({
          ok: true,
          service: "piscok-notify",
          mode: "hemat",
          searchReady: Boolean(cleanStr(env && env.YOUTUBE_API_KEY, 120)),
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        }
      );
    }

    if (request.method === "OPTIONS") {
      if (!isOriginAllowed(origin, env)) {
        return new Response("forbidden", { status: 403 });
      }
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method === "GET" && url.pathname === "/search") {
      return handleYouTubeSearch(request, env, ctx, url, origin);
    }

    if (request.method !== "POST") {
      return new Response("method_not_allowed", { status: 405 });
    }

    if (!isOriginAllowed(origin, env)) {
      return new Response("forbidden", { status: 403 });
    }

    const ua = request.headers.get("User-Agent") || "";
    if (ua && BOT_UA_RE.test(ua)) {
      return new Response("ignored_bot", { status: 200, headers: corsHeaders(origin) });
    }

    let rawBody = "";
    try {
      rawBody = await request.text();
    } catch {
      return new Response("invalid_body", { status: 400, headers: corsHeaders(origin) });
    }

    if (!rawBody || rawBody.length > 4096) {
      return new Response("payload_too_large", { status: 400, headers: corsHeaders(origin) });
    }

    let data;
    try {
      data = JSON.parse(rawBody);
    } catch {
      return new Response("invalid_json", { status: 400, headers: corsHeaders(origin) });
    }

    const expectedKey = cleanStr((env && env.SITE_KEY) || "piscok-v1", 64);
    if (!data || data.key !== expectedKey || !ALLOWED_EVENTS.has(data.event)) {
      return new Response("ignored", { status: 200, headers: corsHeaders(origin) });
    }

    const sessionId = cleanStr(data.sessionId || "anon", 32);
    const page = cleanStr(data.page || "index.html", 40);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const skipDedup = data.event === "game_finished" || data.event === "pomo_done";

    if (!skipDedup && isRateLimited(`${ip}:${sessionId}:${page}:${data.event}`, 12000)) {
      return new Response("rate_limited", { status: 200, headers: corsHeaders(origin) });
    }

    const cfNet = getCfNetworkInfo(request);
    const visitCount =
      typeof data.visitCount === "number" && Number.isFinite(data.visitCount) && data.visitCount >= 1
        ? Math.round(data.visitCount)
        : undefined;
    const info = {
      timeWib: formatWibTime(new Date()),
      sessionId,
      visitCount,
      event: data.event,
      page,
      device: cleanStr(data.device, 40),
      osBrowser: cleanStr(data.osBrowser, 50),
      source: cleanStr(data.source, 60),
      city: cfNet.city,
      geo: cfNet.geo,
      isp: cfNet.isp,
      locationPreset: cleanStr(data.locationPreset, 60),
      mood: cleanStr(data.mood, 24),
      track: cleanStr(data.track, 100),
      extra: cleanStr(data.extra, 160),
    };

    const notifyEvents = new Set(parseCsvList(env && env.NOTIFY_EVENTS, DEFAULT_NOTIFY_EVENTS));
    const tasks = [];

    if (notifyEvents.has(info.event)) {
      tasks.push(sendTelegram(env, info));
      tasks.push(sendDiscord(env, info));
    }

    if (tasks.length) {
      const delivery = Promise.allSettled(tasks);
      if (ctx && typeof ctx.waitUntil === "function") {
        ctx.waitUntil(delivery);
      } else {
        await delivery;
      }
    }

    return new Response("ok", { status: 200, headers: corsHeaders(origin) });
  },
};

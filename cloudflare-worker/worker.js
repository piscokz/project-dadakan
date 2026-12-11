/**
 * ============================================================
 * Piscok — Cloudflare Worker Proxy (Opsi A)
 * Menerima event dari piscokz.github.io -> kirim instan ke:
 *   - Telegram Bot (TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID)
 *   - Discord Webhook (DISCORD_WEBHOOK_URL)
 *   - Google Sheets Web App (GOOGLE_SHEETS_URL, opsional)
 *
 * Semua token & webhook disimpan sebagai Secret di Cloudflare
 * (JANGAN pernah menaruh token langsung di kode ini / GitHub).
 * ============================================================
 */

const ALLOWED_EVENTS = new Set([
  "visit",
  "pin_unlocked",
  "pomo_done",
  "game_finished",
  "session_summary",
]);

const DEFAULT_ALLOWED_ORIGINS = ["https://piscokz.github.io"];
const DEFAULT_NOTIFY_EVENTS = [
  "visit",
  "pin_unlocked",
  "pomo_done",
  "game_finished",
  "session_summary",
];

const BOT_UA_RE =
  /bot|crawl|spider|slurp|mediapartners|headless|lighthouse|pingdom|uptime|wget|curl|python-requests/i;

// Rate-limiter ringan per isolate (mencegah spam beruntun ke Telegram/Discord)
const rateBucket = new Map();
const MAX_BUCKET_ENTRIES = 500;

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

function corsHeaders(origin) {
  const headers = {
    "Content-Type": "text/plain;charset=utf-8",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
  }
  return headers;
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
    case "session_summary":
      return { emoji: "👋", label: "Sesi Selesai", color: 0x94a3b8 };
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
  if (typeof info.durationSec === "number") {
    lines.push(`⏱ <b>Durasi:</b> ${info.durationSec} detik`);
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
  if (typeof info.durationSec === "number") {
    fields.push({ name: "Durasi", value: `${info.durationSec} detik`, inline: true });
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

async function forwardToGoogleSheets(env, rawPayload, cfNet) {
  const sheetsUrl = cleanStr(env && env.GOOGLE_SHEETS_URL, 300);
  if (!sheetsUrl) return;

  const forwarded = {
    ...rawPayload,
    city: cfNet.city,
    geo: cfNet.geo,
    isp: cfNet.isp,
  };

  await fetch(sheetsUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(forwarded),
    redirect: "follow",
  });
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);

    // Health check ringan via GET
    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
      return new Response(JSON.stringify({ ok: true, service: "piscok-notify" }), {
        status: 200,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    if (request.method === "OPTIONS") {
      if (!isOriginAllowed(origin, env)) {
        return new Response("forbidden", { status: 403 });
      }
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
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
      durationSec:
        typeof data.durationSec === "number" && Number.isFinite(data.durationSec)
          ? Math.max(0, Math.round(data.durationSec))
          : undefined,
      extra: cleanStr(data.extra, 160),
    };

    const notifyEvents = new Set(parseCsvList(env && env.NOTIFY_EVENTS, DEFAULT_NOTIFY_EVENTS));
    const tasks = [];

    if (notifyEvents.has(info.event)) {
      tasks.push(sendTelegram(env, info));
      tasks.push(sendDiscord(env, info));
    }
    tasks.push(forwardToGoogleSheets(env, data, cfNet));

    const delivery = Promise.allSettled(tasks);
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(delivery);
    } else {
      await delivery;
    }

    return new Response("ok", { status: 200, headers: corsHeaders(origin) });
  },
};

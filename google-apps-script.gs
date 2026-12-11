/**
 * ============================================================
 * Piscok — Google Apps Script Web App (Access_Log Otomatis)
 * ============================================================
 * Cara pakai:
 * 1. Buat Google Sheets baru (mis. "Piscok Access Log").
 * 2. Buka Extensions -> Apps Script, lalu tempel seluruh kode ini.
 * 3. Klik Save, lalu Deploy -> New deployment -> Web app:
 *    - Execute as : Me
 *    - Who has access : Anyone
 * 4. Salin Web App URL (https://script.google.com/macros/s/.../exec)
 *    dan tempel ke DEFAULT_CONFIG.endpointUrl di sheets-logger.js.
 */

const SITE_KEY = "piscok-v1"; // Harus sama dengan siteKey di sheets-logger.js
const NOTIFY_EMAIL = ""; // Opsional: isi alamat emailmu jika ingin notif instan saat PIN 2404 dibuka

const SHEET_NAME = "Access_Log";
const HEADERS = [
  "Waktu_WIB",
  "Session_ID",
  "Event",
  "Halaman",
  "Perangkat",
  "Lokasi_Preset",
  "Mood_Musik",
  "Lagu_Aktif",
  "Durasi_Detik",
  "Info_Tambahan",
  "Kunjungan_Ke",
  "OS_Browser",
  "Sumber_Link",
  "Kota",
  "Wilayah",
  "ISP",
];

const ALLOWED_EVENTS = {
  visit: true,
  pin_unlocked: true,
  pomo_done: true,
  game_finished: true,
  session_summary: true,
};

function safeCell(value, maxLen) {
  let str = String(value == null ? "" : value).trim();
  if (maxLen && str.length > maxLen) {
    str = str.slice(0, maxLen);
  }
  // Cegah Spreadsheet Formula Injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return str;
}

function getOrCreateLogSheet(ss) {
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
  } else {
    // Jika sheet lama baru punya 10 kolom, otomatis tambahkan header kolom baru di sebelah kanan
    const lastCol = typeof sheet.getLastColumn === "function" ? sheet.getLastColumn() : HEADERS.length;
    if (lastCol < HEADERS.length) {
      const missing = HEADERS.slice(lastCol);
      sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]).setFontWeight("bold");
    }
  }
  return sheet;
}

function isRateLimited(sessionId, page, eventName) {
  const cache = CacheService.getScriptCache();
  // Batasi 1 event sejenis per (sesi + halaman) tiap 12 detik, dan batas global 60 req/menit
  const perKey = "rl:" + sessionId + ":" + page + ":" + eventName;
  if (eventName !== "game_finished" && eventName !== "pomo_done" && cache.get(perKey)) {
    return true;
  }

  const minuteBucket = Math.floor(Date.now() / 60000);
  const globalKey = "rl:global:" + minuteBucket;
  const globalCount = Number(cache.get(globalKey) || 0);
  if (globalCount >= 60) {
    return true;
  }

  cache.put(perKey, "1", 12);
  cache.put(globalKey, String(globalCount + 1), 65);
  return false;
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "";
    if (!raw || raw.length > 4096) {
      return ContentService.createTextOutput("invalid").setMimeType(ContentService.MimeType.TEXT);
    }

    const data = JSON.parse(raw);
    if (!data || data.key !== SITE_KEY || !ALLOWED_EVENTS[data.event]) {
      return ContentService.createTextOutput("ignored").setMimeType(ContentService.MimeType.TEXT);
    }

    const sessionId = safeCell(data.sessionId || "anon", 32);
    const page = safeCell(data.page || "index.html", 40);
    if (isRateLimited(sessionId, page, data.event)) {
      return ContentService.createTextOutput("rate_limited").setMimeType(
        ContentService.MimeType.TEXT
      );
    }

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) {
      return ContentService.createTextOutput("busy").setMimeType(ContentService.MimeType.TEXT);
    }

    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = getOrCreateLogSheet(ss);
      const timeWib = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM-dd HH:mm:ss");
      const durationSec =
        typeof data.durationSec === "number" && isFinite(data.durationSec)
          ? Math.max(0, Math.round(data.durationSec))
          : "";
      const visitCount =
        typeof data.visitCount === "number" && isFinite(data.visitCount) && data.visitCount >= 1
          ? Math.round(data.visitCount)
          : "";

      sheet.appendRow([
        timeWib,
        sessionId,
        safeCell(data.event, 30),
        page,
        safeCell(data.device, 40),
        safeCell(data.locationPreset, 60),
        safeCell(data.mood, 24),
        safeCell(data.track, 100),
        durationSec,
        safeCell(data.extra, 160),
        visitCount,
        safeCell(data.osBrowser, 50),
        safeCell(data.source, 60),
        safeCell(data.city, 40),
        safeCell(data.geo, 96),
        safeCell(data.isp, 64),
      ]);

      if (NOTIFY_EMAIL && data.event === "pin_unlocked") {
        MailApp.sendEmail(
          NOTIFY_EMAIL,
          "[Piscok] PIN Terbuka (" + timeWib + " WIB)",
          [
            "Waktu (WIB): " + timeWib,
            "Kunjungan Ke: " + (visitCount || "-"),
            "Halaman: " + page,
            "Sumber Link: " + safeCell(data.source, 60),
            "OS / Browser: " + safeCell(data.osBrowser, 50),
            "Perangkat: " + safeCell(data.device, 40),
            "Kota / Wilayah: " + safeCell(data.geo || data.city, 96),
            "ISP: " + safeCell(data.isp, 64),
            "Lokasi Preset: " + safeCell(data.locationPreset, 60),
            "Mood / Lagu: " + safeCell(data.mood, 24) + " — " + safeCell(data.track, 100),
            "Info: " + safeCell(data.extra, 160),
          ].join("\n")
        );
      }
    } finally {
      lock.releaseLock();
    }

    return ContentService.createTextOutput("ok").setMimeType(ContentService.MimeType.TEXT);
  } catch (err) {
    return ContentService.createTextOutput("error").setMimeType(ContentService.MimeType.TEXT);
  }
}

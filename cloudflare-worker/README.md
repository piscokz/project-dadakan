# Piscok — Cloudflare Worker Proxy (Opsi A)

Proxy ringan tanpa dependency untuk menerima log otomatis dari [`sheets-logger.js`](../sheets-logger.js) lalu meneruskannya secara paralel ke:
- **Telegram Bot** (notifikasi instan ke HP)
- **Discord Webhook** (embed berwarna rapi)
- **Google Sheets** (opsional, meneruskan semua event ke tab `Access_Log` sekaligus menambahkan wilayah kota/negara otomatis dari Cloudflare)

Semua token & webhook disimpan sebagai **Secret di Cloudflare** (tidak pernah masuk ke kode publik GitHub Pages).

---

## Cara Deploy lewat Dashboard Cloudflare (Tanpa CLI, ~3 Menit)

1. Login ke [dash.cloudflare.com](https://dash.cloudflare.com/) (akun gratis: 100.000 request/hari).
2. Buka **Workers & Pages → Create → Create Worker**, beri nama `piscok-notify`, lalu klik **Deploy**.
3. Klik **Edit code**, ganti seluruh isi `worker.js` dengan isi [`worker.js`](worker.js), lalu klik **Deploy**.
4. Masuk ke tab **Settings → Variables and Secrets → Add**, tambahkan variabel berikut:
   - **Plaintext (Text)**:
     - `ALLOWED_ORIGINS` = `https://piscokz.github.io`
     - `SITE_KEY` = `piscok-v1`
     - `NOTIFY_EVENTS` = `visit,pin_unlocked,pomo_done,game_finished,session_summary` *(bisa dipersempit mis. `pin_unlocked,pomo_done,game_finished` jika hanya ingin notif momen penting)*
   - **Secrets (Encrypted)** — isi sesuai channel yang kamu pakai:
     - **Telegram**: `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID`
     - **Discord**: `DISCORD_WEBHOOK_URL`
     - **Google Sheets (opsional)**: `GOOGLE_SHEETS_URL` = URL Web App Apps Script-mu (`https://script.google.com/macros/s/.../exec`)
5. Salin URL Worker-mu (contoh: `https://piscok-notify.<namamu>.workers.dev`) dan cek dengan membuka URL tersebut di browser — jika muncul `{"ok":true,"service":"piscok-notify"}`, berarti sudah aktif.
6. Tempel URL Worker tersebut ke `DEFAULT_CONFIG.endpointUrl` di [`sheets-logger.js`](../sheets-logger.js) (lalu naikkan versi `?v=` di HTML & `CORE_VERSION` di `sw.js`).

---

## Cara Deploy lewat Wrangler CLI (Alternatif)

```bash
cd cloudflare-worker
npx wrangler login
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID
# Opsional:
# npx wrangler secret put DISCORD_WEBHOOK_URL
# npx wrangler secret put GOOGLE_SHEETS_URL
npx wrangler deploy
```

## Cara Mendapatkan Token Telegram / Discord Singkat

- **Telegram**:
  1. Chat `@BotFather` → `/newbot` → salin token sebagai `TELEGRAM_BOT_TOKEN`.
  2. Mulai chat dengan bot barumu (klik **Start**), lalu chat `@userinfobot` (atau cek `https://api.telegram.org/bot<TOKEN>/getUpdates`) untuk menyalin angka `id` sebagai `TELEGRAM_CHAT_ID`.
- **Discord**:
  1. Buka pengaturan channel Discord → **Integrations → Webhooks → New Webhook** → klik **Copy Webhook URL** dan simpan sebagai `DISCORD_WEBHOOK_URL`.

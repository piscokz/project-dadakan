# Piscok — Cloudflare Worker Proxy (Notifikasi Mode Hemat + Cari Lagu YouTube)

Satu Worker ringan tanpa dependency untuk:
1. **`POST /`** — notifikasi akses otomatis (Mode Hemat) ke **Telegram Bot** / **Discord Webhook**.
2. **`GET /search?q=...`** — proxy pencarian lagu **YouTube Data API v3** dengan **Edge Cache 24 jam** agar hemat kuota gratis 100 pencarian/hari, API key tersembunyi aman di Secret Cloudflare, dan anti-spam per IP.

## Variabel & Secrets di Cloudflare Dashboard
Buka `piscok-notify` → **Settings → Variables and Secrets**:
- **Variable (Text)**:
  - `ALLOWED_ORIGINS` = `https://piscokz.github.io`
  - `SITE_KEY` = `piscok-v1`
  - `NOTIFY_EVENTS` = `visit,pin_unlocked,pomo_done,game_finished` *(opsional)*
- **Secret (Encrypted)**:
  - `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID`
  - `DISCORD_WEBHOOK_URL` *(opsional)*
  - `YOUTUBE_API_KEY` *(wajib untuk pencarian kata kunci di YouTube)*

## Cara Mendapatkan `YOUTUBE_API_KEY` Gratis (~2 Menit)
1. Buka [console.cloud.google.com](https://console.cloud.google.com/) → buat project baru (mis. `Piscok Music`).
2. Masuk ke **APIs & Services → Library** → cari **YouTube Data API v3** → klik **Enable**.
3. Masuk ke **APIs & Services → Credentials → + Create Credentials → API key**.
4. *(Rekomendasi keamanan)* klik **Edit API key → API restrictions → Restrict key → centang YouTube Data API v3** → Save.
5. Salin API key → simpan sebagai Secret **`YOUTUBE_API_KEY`** di Cloudflare Dashboard → Deploy.
6. Buka `https://piscok-notify.<akun>.workers.dev` di browser — jika muncul `"searchReady":true`, pencarian YouTube sudah aktif penuh!

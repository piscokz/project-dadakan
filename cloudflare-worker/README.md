# Piscok — Cloudflare Worker Proxy (Mode Hemat)

Proxy ringan tanpa dependency untuk menerima notifikasi akses otomatis dari [`sheets-logger.js`](../sheets-logger.js) lalu mengirimnya secara instan ke **Telegram Bot** (dan opsional **Discord Webhook**).

### Kenapa Mode Hemat?
- **Hanya 1–2 request kecil per kunjungan** (~0,4 KB): `visit` (maks 1x per sesi, ditunda saat browser idle), `pin_unlocked` (maks 1x per sesi), `pomo_done`, dan `game_finished`.
- **Tanpa `session_summary` & tanpa Google Sheets** agar tidak membebani jaringan maupun eksekusi Worker.
- **Otomatis berhenti saat offline atau *Data Saver* aktif** di HP pengunjung.
- Semua token disimpan aman sebagai **Secret** di Cloudflare (tidak pernah masuk ke GitHub).

## Variabel & Secrets di Cloudflare Dashboard
- **Variable (Text)**:
  - `ALLOWED_ORIGINS` = `https://piscokz.github.io`
  - `SITE_KEY` = `piscok-v1`
  - `NOTIFY_EVENTS` = `visit,pin_unlocked,pomo_done,game_finished` *(opsional)*
- **Secret (Encrypted)**:
  - `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID`
  - `DISCORD_WEBHOOK_URL` *(opsional)*

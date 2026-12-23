# Piscok

Halaman interaksi langsung satu layar bertema langit, permukaan air, cuaca, dan waktu nyata **Kalangsari, Rengasdengklok, Karawang** & **Jebres, Surakarta** dengan gerbang PIN 4 digit, musik adaptif bertransisi halus, pengatur waktu **Fokus Pomodoro**, serta katalog mini game.

## Halaman & Berkas

| File | Isi |
| --- | --- |
| `index.html` | Halaman utama **Piscok**: gerbang PIN tanggal lahir, kanvas penuh layar, jam & cuaca live Kalangsari, Rengasdengklok / Jebres, kontrol suasana, musik adaptif, dan panel Pomodoro. |
| `live.css` | Tata letak penuh layar, kaca adaptif siang–malam, gerbang PIN, dock & laci suasana, panel Pomodoro, tombol Zen di ujung kanan atas, dan responsif mobile. |
| `live.js` | Logika PIN 4 digit, dual-lokasi Open-Meteo (`Kalangsari, Rengasdengklok, Karawang` default + `Jebres, Surakarta`), penjadwal musik berbasis katalog `tracks.json` (antrean acak anti-ulang & *just-in-time prefetch* 25 detik) dengan fade/crossfade halus, kanvas interaktif, dan Pomodoro timer. |
| `tracks.json` | Katalog daftar lagu adaptif berdasarkan mood (`birthdayHe`, `rainyNight`, `night`, `day`). Siap diperluas hingga 100+ lagu (file lokal maupun URL CDN/R2) tanpa mengubah kode `live.js`. |
| `dashboard.html` | Katalog mini game & fitur fokus (**Nocturne Keys** & **Fokus Pomodoro**). |
| `nocturne-keys.html` | Halaman permainan ritme 4-jalur **Nocturne Keys**. |
| `dashboard.css` | Tema katalog & kabinet game. |
| `rhythm.js` | Mesin permainan ritme, melodi kustom Web Audio API, efek suara kucing saat salah tekan, dan penilaian akurasi. |
| `sheets-logger.js` | Modul notifikasi akses otomatis **Mode Hemat** (non-blocking, ditunda saat idle, 1x `visit` per sesi, menghormati offline & *Data Saver*) di `index.html`, `dashboard.html`, dan `nocturne-keys.html`. |
| `cloudflare-worker/` | Proxy **Cloudflare Worker** (`worker.js`, `wrangler.toml`, panduan) untuk notifikasi instan ke **Telegram / Discord** lengkap dengan kunjungan ke-berapa, kota, wilayah, ISP, OS/browser, dan sumber link. |
| `sw.js` & `sw-register.js` | Service Worker untuk precache aset inti (`tracks.json`, `sheets-logger.js`, `cat-1..3.mp3`, `live.css`, `live.js`, dll.) dan strategi Network-First pada HTML, sambil membiarkan file musik besar streaming langsung sesuai permintaan. |

## Menjalankan

```bash
python3 -m http.server 8000
```

Buka `http://localhost:8000/`. Jangan buka lewat `file://` karena audio, Service Worker, dan font membutuhkan server HTTP.

## Fitur & Interaksi (`index.html`)

- **PIN (4 digit)** — masukkan tanggal dan bulan lahir (`2404`) untuk membuka halaman utama, atau gunakan pintasan ke `dashboard.html` tanpa PIN.
- **Dual Lokasi Live** — default **Kalangsari, Rengasdengklok, Karawang**, dapat diganti langsung ke **Jebres, Surakarta** lewat tombol lokasi di pojok kiri atas atau dari laci **Suasana**.
- **Suara & Musik Adaptif (Default ON, Fade Halus, Siap 100+ Lagu)**:
  - **Dropdown Suara, Volume & Mixer Suasana**: tombol suara membuka dropdown berisi sakelar **Hidup/Mati**, slider **Volume (0–100%)**, serta **Ambient Sound Mixer** 4 lapis sintetis Web Audio (`Hujan`, `Angin`, `Jangkrik`, `Api Unggun` — 0 KB aset eksternal, lengkap dengan preset cepat **Auto / Hujan / Malam** yang tersimpan di `localStorage` dan menyalakan tungku api unggun mini di dermaga).
  - **Posisi lagu terjaga**: mematikan lalu menyalakan kembali suara melanjutkan lagu dari detik terakhir tanpa mengulang dari awal.
  - **Transisi ON &rarr; OFF bergema halus**: suara mengering perlahan dengan ekor gema hangat sebelum jeda, dan transisi **OFF &rarr; ON** naik bertahap (down-to-up) agar tidak mengagetkan.
  - **Katalog `tracks.json` + Streaming Hemat Memori**: daftar lagu dimuat dari `tracks.json` per mood (`birthdayHe` 26 Des, `rainyNight` malam hujan > 70%, `night` 18:00–04:59, `day` 05:00–17:59). Meski katalog berisi 100+ lagu, hanya **1 lagu aktif** dan paling banyak **1 lagu berikutnya** (*just-in-time prefetch* ~25 detik sebelum lagu habis, dan otomatis nonaktif saat *Data Saver* aktif) yang pernah di-buffer pada 2 dek audio (`deckA`/`deckB`) dengan antrean acak anti-ulang per mood.
  - **Jadwal lagu bawaan**:
    - **26 Desember** (sepanjang hari): `moon_halo.flac`
    - **Malam dengan potensi hujan > 70%**: `Cry — Cigarettes After Sex`
    - **Malam lainnya (18:00–04:59)**: `Anything You Want — Reality Club`
    - **Pagi–Siang (05:00–17:59)**: `hbd.mp3`
  - Setiap lagu memakai fade-in, fade-out akhir lagu, dan jeda ~4 detik antar pengulangan (atau ~9 detik untuk `hbd.mp3`); pada mode **LIVE**, jika jadwal lagu berubah saat lagu sedang berputar, lagu tetap diputar hingga selesai sebelum beralih ke lagu baru, sedangkan pada mode **Simulasi** perpindahan lagu langsung *crossfade* halus agar mudah dicoba.
  - **Cari Lagu (`Lagu`) — YouTube + Katalog Lokal**: cari lagu mainstream penuh lewat proxy **YouTube Data API v3** di Cloudflare Worker (Edge Cache 24 jam agar hemat kuota 100 pencarian/hari), saring katalog `tracks.json` secara instan, atau tempel langsung link YouTube (`0` kuota API). Pemutar mini YouTube tersinkronisasi dengan tombol suara, slider volume, ducking Pomodoro **25%**, dan tombol **Otomatis** untuk kembali ke musik jadwal.
- **Fokus Pomodoro (`Fokus`)** — preset `25` / `5` / `15` menit dengan progress bar, mini-pill saat panel ditutup, serta pop-up konfirmasi saat waktu habis (volume lagu & hujan otomatis turun ke **25%** sampai tombol **Konfirmasi** ditekan, dan musik tetap berjalan saat berpindah tab).
- **Interaksi Kanvas & Kucing Siluet Interaktif**: ketuk langit (nada pentatonik + percikan cahaya; ketuk ganda untuk lentera), usap langit atas (bintang jatuh & angin), ketuk/usap air (riak air), ketuk matahari/bulan, serta **kucing siluet interaktif di dermaga** yang berjalan santai, menggeliat, bisa diketuk/diusap (keluar partikel hati + suara dengkuran 26 Hz + meong), bisa dipanggil dengan mengetuk papan dermaga, berteduh di bawah kanopi saat hujan, menghangatkan diri di dekat api unggun, dan meringkuk tidur dengan partikel `z` saat malam tenang atau Mode Zen.
- **Pintasan keyboard** (setelah terbuka):
  - `A S D F G H J K` atau `1`–`8`: mainkan nada langit & percikan.
  - `L`: lepaskan lentera terbang.
  - `Space`: luncurkan bintang jatuh.
  - `C`: sapa kucing di dermaga.
  - `R`: ganti preset cuaca.
  - `M`: nyalakan / matikan suara.
  - `H` / `Esc`: masuk atau keluar dari mode Zen.

## Notifikasi Akses Otomatis & Proxy Pencarian YouTube (Cloudflare Workers)

- Deploy [`cloudflare-worker/worker.js`](cloudflare-worker/worker.js) mengikuti panduan [`cloudflare-worker/README.md`](cloudflare-worker/README.md), atur Secrets Telegram/Discord dan **`YOUTUBE_API_KEY`** di Cloudflare Dashboard.
- Mode Hemat hanya mengirim maksimal **1x `visit` per sesi** (ditunda saat browser idle) dan momen inti (`pin_unlocked`, `pomo_done`, `game_finished`), tanpa `session_summary` serta otomatis nonaktif saat offline atau *Data Saver* aktif.
- Endpoint `GET /search` pada Worker yang sama menyediakan pencarian lagu YouTube dengan Edge Cache 24 jam dan pembatasan per IP.

## Catatan

- Situs statis murni tanpa build step. Font diambil dari Google Fonts.
- PIN gerbang (`2404`) tersimpan di sisi klien karena ini situs statis; jangan dipakai untuk data sensitif. Katalog mini game (`dashboard.html`) tetap bisa dibuka langsung tanpa PIN.
- Status suara default adalah **Hidup** dan otomatis aktif begitu ada interaksi pertama (mengikuti kebijakan autoplay browser).
- Setiap pembaruan aset, naikkan versi `?v=` di HTML dan `CORE_VERSION` di `sw.js` agar cache Service Worker lama otomatis dibersihkan.

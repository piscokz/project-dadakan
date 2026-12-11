# Piscok

Halaman interaksi langsung satu layar bertema langit, permukaan air, cuaca, dan waktu nyata **Kalangsari, Rengasdengklok, Karawang** & **Jebres, Surakarta** dengan gerbang PIN 4 digit, musik adaptif bertransisi halus, pengatur waktu **Fokus Pomodoro**, serta katalog mini game.

## Halaman & Berkas

| File | Isi |
| --- | --- |
| `index.html` | Halaman utama **Piscok**: gerbang PIN tanggal lahir, kanvas penuh layar, jam & cuaca live Kalangsari, Rengasdengklok / Jebres, kontrol suasana, musik adaptif, dan panel Pomodoro. |
| `live.css` | Tata letak penuh layar, kaca adaptif siang–malam, gerbang PIN, dock & laci suasana, panel Pomodoro, tombol Zen di ujung kanan atas, dan responsif mobile. |
| `live.js` | Logika PIN 4 digit, dual-lokasi Open-Meteo (`Kalangsari, Rengasdengklok, Karawang` default + `Jebres, Surakarta`), penjadwal lagu 4-track dengan fade-in/fade-out/crossfade halus, kanvas interaktif, dan Pomodoro timer. |
| `dashboard.html` | Katalog mini game & fitur fokus (**Nocturne Keys** & **Fokus Pomodoro**). |
| `nocturne-keys.html` | Halaman permainan ritme 4-jalur **Nocturne Keys**. |
| `dashboard.css` | Tema katalog & kabinet game. |
| `rhythm.js` | Mesin permainan ritme, melodi kustom Web Audio API, efek suara kucing saat salah tekan, dan penilaian akurasi. |
| `sw.js` & `sw-register.js` | Service Worker untuk precache aset inti (`cat-1..3.mp3`, `live.css`, `live.js`, dll.) dan strategi Network-First pada HTML. |

## Menjalankan

```bash
python3 -m http.server 8000
```

Buka `http://localhost:8000/`. Jangan buka lewat `file://` karena audio, Service Worker, dan font membutuhkan server HTTP.

## Fitur & Interaksi (`index.html`)

- **PIN (4 digit)** — masukkan tanggal dan bulan lahir (`2404`) untuk membuka halaman utama, atau gunakan pintasan ke `dashboard.html` tanpa PIN.
- **Dual Lokasi Live** — default **Kalangsari, Rengasdengklok, Karawang**, dapat diganti langsung ke **Jebres, Surakarta** lewat tombol lokasi di pojok kiri atas atau dari laci **Suasana**.
- **Suara & Musik Adaptif (Default ON, Fade Halus)**:
  - **Dropdown Suara & Volume**: tombol suara membuka dropdown berisi sakelar **Hidup/Mati** dan slider **Volume (0–100%)**.
  - **Posisi lagu terjaga**: mematikan lalu menyalakan kembali suara melanjutkan lagu dari detik terakhir tanpa mengulang dari awal.
  - **Transisi ON &rarr; OFF bergema halus**: suara mengering perlahan dengan ekor gema hangat sebelum jeda, dan transisi **OFF &rarr; ON** naik bertahap (down-to-up) agar tidak mengagetkan.
  - **26 Desember** (sepanjang hari): `moon_halo.flac`
  - **Malam dengan potensi hujan > 70%**: `Cry — Cigarettes After Sex`
  - **Malam lainnya (18:00–04:59)**: `Anything You Want — Reality Club`
  - **Pagi–Siang (05:00–17:59)**: `hbd.mp3`
  - Setiap lagu memakai fade-in, fade-out akhir lagu, dan jeda ~4 detik antar pengulangan (atau ~9 detik untuk `hbd.mp3`); pada mode **LIVE**, jika jadwal lagu berubah saat lagu sedang berputar, lagu tetap diputar hingga selesai sebelum beralih ke lagu baru, sedangkan pada mode **Simulasi** perpindahan lagu langsung *crossfade* halus agar mudah dicoba.
- **Fokus Pomodoro (`Fokus`)** — preset `25` / `5` / `15` menit dengan progress bar, mini-pill saat panel ditutup, serta pop-up konfirmasi saat waktu habis (volume lagu & hujan otomatis turun ke **25%** sampai tombol **Konfirmasi** ditekan, dan musik tetap berjalan saat berpindah tab).
- **Interaksi Kanvas**: ketuk langit (nada pentatonik + percikan cahaya; ketuk ganda untuk lentera), usap langit atas (bintang jatuh & angin), ketuk/usap air (riak air), ketuk matahari/bulan/kucing di dermaga.
- **Pintasan keyboard** (setelah terbuka):
  - `A S D F G H J K` atau `1`–`8`: mainkan nada langit & percikan.
  - `L`: lepaskan lentera terbang.
  - `Space`: luncurkan bintang jatuh.
  - `C`: sapa kucing di dermaga.
  - `R`: ganti preset cuaca.
  - `M`: nyalakan / matikan suara.
  - `H` / `Esc`: masuk atau keluar dari mode Zen.

## Catatan

- Situs statis murni tanpa build step. Font diambil dari Google Fonts.
- PIN gerbang (`2404`) tersimpan di sisi klien karena ini situs statis; jangan dipakai untuk data sensitif. Katalog mini game (`dashboard.html`) tetap bisa dibuka langsung tanpa PIN.
- Status suara default adalah **Hidup** dan otomatis aktif begitu ada interaksi pertama (mengikuti kebijakan autoplay browser).
- Setiap pembaruan aset, naikkan versi `?v=` di HTML dan `CORE_VERSION` di `sw.js` agar cache Service Worker lama otomatis dibersihkan.

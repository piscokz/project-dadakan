# Langit Karawang

Halaman interaksi langsung satu layar bertema langit, permukaan air, cuaca, dan waktu nyata **Karawang** (tanpa gerbang PIN atau halaman buku), disertai katalog mini game.

## Halaman & Berkas

| File | Isi |
| --- | --- |
| `index.html` | Halaman utama **Langit Karawang**: kanvas penuh layar, jam & cuaca live Karawang, kontrol suasana, serta akses ke katalog mini game. |
| `live.css` | Tata letak penuh layar, kaca adaptif siang–malam, kontrol dock & laci suasana, mode Zen, dan responsif mobile. |
| `live.js` | Sinkronisasi waktu & cuaca Open-Meteo Karawang, kanvas langit–air interaktif (riak, lentera, bintang jatuh, kunang-kunang, hujan, petir, kucing dermaga), serta soundscape Web Audio. |
| `dashboard.html` | Katalog mini game (pemilih permainan). |
| `nocturne-keys.html` | Halaman permainan ritme 4-jalur **Nocturne Keys**. |
| `dashboard.css` | Tema katalog & kabinet game. |
| `rhythm.js` | Mesin permainan ritme, melodi kustom Web Audio API, efek suara kucing saat salah tekan, dan penilaian akurasi. |
| `sw.js` & `sw-register.js` | Service Worker untuk precache aset inti (`cat-1..3.mp3`, `live.css`, `live.js`, dll.) dan strategi Network-First pada HTML. |

## Menjalankan

```bash
python3 -m http.server 8000
```

Buka `http://localhost:8000/`. Jangan buka lewat `file://` karena audio, Service Worker, dan font membutuhkan server HTTP.

## Interaksi Langsung (`index.html`)

- **Ketuk / klik langit** — memunculkan percikan cahaya & nada pentatonik sesuai posisi horizontal; **ketuk ganda** melepaskan lentera terbang.
- **Usap / seret di langit** — menggambar jejak cahaya, mengembuskan angin, dan usapan cepat di langit atas memicu bintang jatuh.
- **Ketuk / usap permukaan air** — membuat riak air dan bunyi tetes air.
- **Ketuk matahari, bulan, atau kucing di dermaga** — memicu reaksi khusus (halo, sapaan kucing, dan suara meong saat audio aktif).
- **Dock bawah & Laci Suasana** — lepaskan lentera, luncurkan bintang jatuh, sapa kucing, atau simulasi jam (15 menit), preset cuaca (`Live`, `Cerah`, `Gerimis`, `Hujan`, `Badai`), dan kekuatan angin.
- **Pintasan keyboard**:
  - `A S D F G H J K` atau `1`–`8`: mainkan nada langit & percikan.
  - `L`: lepaskan lentera terbang.
  - `Space`: luncurkan bintang jatuh.
  - `C`: sapa kucing di dermaga.
  - `R`: ganti preset cuaca.
  - `M`: nyalakan / matikan suara ambient.
  - `H` / `Esc`: masuk atau keluar dari mode Zen.

## Catatan

- Situs statis murni tanpa build step. Font diambil dari Google Fonts.
- Suara ambient dimulai dalam keadaan mati agar tidak memutar audio otomatis tanpa interaksi pengguna; aktifkan lewat tombol **Suara** atau tombol `M`.
- Setiap pembaruan aset, naikkan versi `?v=` di HTML dan `CORE_VERSION` di `sw.js` agar cache Service Worker lama otomatis dibersihkan.

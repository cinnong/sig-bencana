# SIG-Kebencanaan

Peta interaktif untuk memantau bencana terkini di Indonesia (banjir, erupsi, kebakaran) dengan Leaflet, clustering, heatmap, filter, dan timeline. Dibangun mobile-first dengan Tailwind.

## Fitur
- Peta Leaflet dengan marker clustering dan layer heatmap.
- Sidebar timeline interaktif, klik untuk fokus ke peta.
- Filter jenis bencana, rentang tanggal, dan provinsi.
- Popup detail berisi severity, korban, media foto/video, dan tautan sumber berita.
- Dukungan feed eksternal: set `VITE_INCIDENTS_API` untuk memakai GeoJSON live; fallback ke sample lokal.
- Real-time: koneksi SSE (`VITE_SSE_URL`) atau WebSocket (`VITE_WS_URL`) untuk menambahkan kejadian baru; bila tidak diset, fallback ke demo interval.
- Microinteractions: hover/press states, kartu glowing, FAB fokus peta.
- Mobile-first responsive layout.

## Struktur
- index.html — entry Vite.
- src/main.js — inisialisasi peta, filter, timeline, ekspor, realtime demo.
- src/style.css — Tailwind + gaya kustom.
- data/sample/incidents.geojson — contoh dataset (≥5 kejadian) dengan metadata lengkap.
- tests/geojson.test.js — validasi sederhana struktur GeoJSON.
- tailwind.config.js, postcss.config.js — konfigurasi styling.
- package.json — skrip npm (start/build/test).

## Prasyarat
- Node.js 18+ dan npm.

## Menjalankan
```bash
npm install
npm run dev   # atau npm start
```
Buka URL yang tercetak (default http://localhost:5173).

### Variabel lingkungan (opsional)
- `VITE_INCIDENTS_API` — endpoint GeoJSON FeatureCollection awal (prefetch).
- `VITE_SSE_URL` — endpoint Server-Sent Events; setiap event diharapkan memuat sebuah Feature atau FeatureCollection.
- `VITE_WS_URL` — endpoint WebSocket; payload pesan diharapkan memuat Feature atau FeatureCollection.

## Build produksi
```bash
npm run build
npm run preview   # meninjau hasil build
```
Output akan berada di folder `dist/`.

## Testing
```bash
npm test
```
Memvalidasi struktur GeoJSON sample.

## Data contoh
Contoh dataset (2025) kini mencakup berbagai provinsi (Sumatera, Jawa, Bali, Nusa Tenggara, Kalimantan, Sulawesi, Maluku, Papua) dengan ≥20 kejadian flood/eruption/fire. Sumber memakai halaman utama media kredibel (CNN Indonesia, Antara, Kompas, Detik, Tempo, Tribun) agar link selalu valid.

Setiap feature menyertakan: id, title, type, datetime (ISO), severity, casualties, province, location, source, source_url, media[], last_updated.

## Catatan deploy
- Aplikasi statis: hasil build `dist/` bisa di-deploy ke Netlify/Vercel/Cloudflare Pages.
- Jika memakai path base khusus, set `base` di `vite.config.js` atau lewat env `BASE` (opsional).
- Jika memakai API live, set env `VITE_INCIDENTS_API` ke endpoint GeoJSON Anda; jika tidak, app otomatis fallback ke sample `/data/sample/incidents.geojson`.

## Ide pengembangan lanjut
1) Hubungkan ke feed real-time (BMKG/BNPB) lewat WebSocket/SSE/REST.
2) Tambahkan layer lain (curah hujan, elevasi) dan analisis spasial sederhana.
3) Simpan filter & viewport di localStorage.
4) Tambahkan i18n (ID/EN) dan dark mode opsional.

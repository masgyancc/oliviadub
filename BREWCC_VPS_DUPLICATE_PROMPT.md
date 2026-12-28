# Prompt: duplikat BrewCC ke VPS + domain baru

Salin semua teks di bawah garis ke Claude di VS Code yang sudah terhubung ke VPS lewat SSH. Isi dulu bagian **[ISI]**.

---

Kamu bekerja di VPS saya lewat SSH. Tugasmu: memasang **duplikat aplikasi BrewCC** (fork self-hosted dari Dub, link shortener berbasis Next.js) di VPS ini dengan domain baru. BrewCC yang sekarang berjalan di Vercel (`app.brewcc.online`) adalah **production yang tidak boleh terganggu**.

## Data dari saya [ISI]
- Domain baru: `[ISI: contoh brandbaru.com]`. Dashboard di `app.<domain>`, API di `api.<domain>`. Domain utama di-redirect ke dashboard.
- Domain shortlink bersama (opsional): `[ISI atau kosongkan]`
- DNS domain dikelola di: `[ISI: Cloudflare / Namecheap / lainnya]`
- Jenis duplikat: `[ISI: "instance terpisah" (user dan data baru, kosong) ATAU "salinan data" (ikut menyalin user/link/klik dari BrewCC)]`
- Spesifikasi VPS: `[ISI: OS, vCPU, RAM, disk]`
- Akun master admin pertama: `[ISI: email]`

Kalau ada bagian yang belum terisi, tanyakan dulu sebelum mulai.

## Aturan keamanan (wajib)
1. **Jangan pernah menampilkan secret** (password, token, API key, isi `.env`) di output, log, commit, atau dokumen. Saat mengecek env, tampilkan nama variable saja atau `set/kosong`.
2. **Jangan menyentuh layanan production BrewCC**: database PlanetScale, Tinybird `oliviaevergarden44_workspace`, Upstash, bucket R2, project Vercel `dub`, bot Telegram, OAuth app Google/GitHub milik BrewCC. Duplikat memakai **layanan dan kredensial baru sendiri**.
3. Jenis "salinan data": baca dari production **hanya read-only** (dump/ekspor). Tidak ada `DELETE`, `DROP`, `TRUNCATE`, `prisma db push --accept-data-loss`, atau `migrate reset` di database mana pun tanpa persetujuan saya.
4. Perintah yang mengubah sistem VPS (install paket, firewall, systemd, Caddy/Nginx) dijelaskan dulu lalu tunggu persetujuan saya. Perintah baca boleh langsung.
5. Jangan `git push` ke repo GitHub. Jangan force push. Perubahan kode dikerjakan di branch lokal di VPS.
6. Kalau membutuhkan nilai secret, minta saya mengisinya sendiri langsung di file `.env` di VPS. Jangan minta saya menempelkannya di chat.

## Fakta tentang kode
- Repo: `https://github.com/masgyancc/oliviadub`, branch `main`. Monorepo pnpm + Turborepo. Aplikasi utama di `apps/web`.
- **Node 22.x wajib** (lihat `.nvmrc`; Node 25 gagal build). **pnpm 9.15.9** (`corepack enable && corepack prepare pnpm@9.15.9 --activate`).
- Build: `pnpm install`, lalu `pnpm --filter web... build` atau `turbo run build`. Turbo juga membangun `packages/ui` (tsup + DTS), jadi error type di sana juga menggagalkan build.
- Jalankan: `next start` di `apps/web`. `next build` butuh RAM besar: VPS kurang dari 8 GB perlu swap 4–8 GB.
- Prisma 6 dengan schema di `apps/web/prisma/schema`, `relationMode = "prisma"`. Database baru: `prisma db push` (karena kosong). Lalu jalankan migrasi tambahan BrewCC di `apps/web/prisma/brewcc-migrations/*/01_up.sql` (dan `02_backfill.sql` / `04_enterprise_backfill.sql` kalau ada) secara berurutan menurut tanggal, setelah dicek apakah tabel atau kolomnya sudah dibuat `db push`.
- Domain diatur lewat env: `NEXT_PUBLIC_APP_DOMAIN=app.<domain>` (API otomatis `api.<domain>`, cookie di `.<domain>`), `NEXTAUTH_URL=https://app.<domain>`, `NEXT_PUBLIC_APP_SHORT_DOMAIN`, `NEXT_PUBLIC_DUB_DEFAULT_DOMAINS` (urutannya dipetakan ke kolom tabel `DefaultDomains`, maks 8). `NEXT_PUBLIC_*` di-inline saat build, jadi ubah lalu build ulang.
- `apps/web/middleware.ts` punya `BRAND_REDIRECT_DOMAINS = new Set(["brewcc.online"])`. Untuk duplikat, ganti dengan domain baru (sebaiknya jadikan env).
- Teks brand dan halaman legal: `apps/web/public/legal/*.html`, nama "BrewCC" di UI dan email (`EMAIL_FROM_DOMAIN`).
- Daftar env lengkap: `apps/web/.env.example`. Penjelasan khusus BrewCC: `BREWCC_ENV_REFERENCE.md`, `DEPLOY-CHECKLIST.md`, `BREWCC_TELEGRAM_BOT.md`, `BREWCC_DOMAIN_ACCESS.md`.

## Bagian yang bergantung pada Vercel dan harus diganti di VPS
| Fitur | Di Vercel | Pengganti di VPS |
|---|---|---|
| Custom domain user + SSL | `lib/api/domains/{add-domain-vercel,remove-domain-vercel,verify-domain,get-config-response,get-domain-response,configure-vercel-nameservers}.ts` memanggil `api.vercel.com` | Reverse proxy **Caddy dengan on-demand TLS** + endpoint `ask` di app yang hanya mengizinkan hostname terdaftar dan terverifikasi di tabel `Domain`. Ubah fungsi-fungsi itu supaya tidak memanggil Vercel. Verifikasi dilakukan lewat cek DNS (CNAME/A ke VPS). Ubah `NEXT_PUBLIC_CUSTOM_DOMAIN_CNAME` / `NEXT_PUBLIC_CUSTOM_DOMAIN_A_RECORD` ke host/IP VPS. |
| Cron | `apps/web/vercel.json` (11 jadwal) | systemd timer atau crontab yang memanggil `https://app.<domain>/api/cron/...` dengan header `Authorization: Bearer $CRON_SECRET`, dengan jadwal yang sama persis seperti di `vercel.json`. Matikan cron yang tidak relevan (domain renewal payments, backup) kalau fiturnya tidak dipakai. |
| Edge Config | `lib/edge-config/*` (`EDGE_CONFIG`) | Pastikan aman saat `EDGE_CONFIG` kosong. Kalau tidak aman, ganti dengan Redis/DB. |
| Header geolokasi (`x-vercel-ip-country` dll.) | Diisi Vercel | Kalau di belakang Cloudflare proxy: petakan dari `cf-ipcountry` / `cf-connecting-ip`. Kalau tanpa proxy: GeoIP (MaxMind GeoLite2) di middleware atau di reverse proxy. Pastikan IP asli pengunjung yang tercatat, bukan IP proxy. |
| Anti-DDoS / WAF | Vercel Firewall | Cloudflare (proxy) untuk domain platform, plus rate limit di Caddy/Nginx atau di middleware (Upstash sudah tersedia). |
| `maxDuration` fungsi | `vercel.json` | Pastikan timeout reverse proxy cukup (cron sampai 600 detik). |

## Layanan baru yang perlu disiapkan (akun/kredensial baru, bukan milik BrewCC)
1. **Database MySQL**: PlanetScale baru (paling mudah), atau MySQL 8 di VPS ditambah `ps-http-sim` (driver app memakai PlanetScale HTTP; lihat `DEPLOY-CHECKLIST.md` opsi B), dengan `DATABASE_URL` dan `PLANETSCALE_DATABASE_URL`.
2. **Tinybird**: workspace baru, lalu deploy datafile di `packages/tinybird` dengan Tinybird CLI. `TINYBIRD_API_KEY` **harus Workspace admin token** (atau token dengan READ semua pipe + APPEND datasource). Token yang hanya punya scope datasource membuat analytics error 403 "Workspace not found".
3. **Upstash Redis** + **QStash** baru. QStash memanggil balik ke `https://app.<domain>`, jadi app harus bisa diakses publik.
4. **Storage S3/R2** baru untuk gambar, dengan `STORAGE_BASE_URL` domain sendiri (misalnya `assets.<domain>`).
5. **OAuth**: GitHub OAuth App baru (callback `https://app.<domain>/api/auth/callback/github`). Google OAuth client baru di project Google Cloud baru (audience External, publish ke production, authorized domain `<domain>`, redirect `https://app.<domain>/api/auth/callback/google`).
6. **Bot Telegram baru** dari BotFather (bot BrewCC jangan dipakai ulang), lalu setWebhook ke `https://app.<domain>/api/telegram/webhook`.
7. Opsional: Resend/SMTP untuk email.

## Urutan kerja
1. **Survei VPS (read-only)**: OS, CPU/RAM/disk, swap, port 80/443 terbuka, Node/pnpm/Docker terpasang atau belum. Laporkan, lalu usulkan rencana instalasi.
2. **Siapkan runtime**: Node 22, pnpm 9.15.9, Caddy, swap kalau RAM kurang, user non-root untuk app, firewall (ufw: 22, 80, 443).
3. **Clone repo** ke direktori app, buat branch lokal `vps-<domain>`.
4. **Buat `.env`** dari `.env.example`. Saya isi sendiri nilai-nilai secret-nya. Kamu cek hanya nama dan status `set/kosong`.
5. **Ubah kode untuk VPS** (tabel di atas): domain custom via Caddy on-demand TLS, `BRAND_REDIRECT_DOMAINS`, header geolokasi, Edge Config, teks legal dan brand. Commit di branch lokal dengan pesan yang jelas.
6. **Database**: `prisma generate`, `prisma db push` ke database **baru**, lalu migrasi BrewCC. Kalau jenisnya "salinan data", tunggu langkah 11.
7. **Tinybird**: deploy datafile ke workspace baru, lalu tes satu pipe (`v4_count`) memakai token di `.env` tanpa menampilkan token.
8. **Build** (`turbo run build`), lalu jalankan dengan **systemd** (restart otomatis, log ke journald). Port internal misalnya 3000.
9. **Caddy**: `app.<domain>`, `api.<domain>`, redirect domain utama ke app, on-demand TLS untuk domain custom (dengan `ask` endpoint), header `X-Forwarded-*` yang benar.
10. **Cron** dari `vercel.json` sebagai systemd timer atau crontab.
11. Hanya kalau jenisnya "salinan data", dan setelah saya setujui: dump read-only dari database BrewCC lalu impor ke database baru. Ekspor/impor data Tinybird juga, kalau klik lama perlu ikut. Ingat: URL gambar lama menunjuk ke `assets.lilac-orbit.com`, dan URL link/domain lama tetap milik BrewCC.
12. **Verifikasi**:
    - `https://app.<domain>/login` 200
    - `https://api.<domain>/links` 401 tanpa key
    - login GitHub dan Google
    - buat workspace dan link
    - redirect link di domain custom
    - analytics muncul
    - bot Telegram `/menu`
    - cron berjalan (cek log)
13. **Dokumentasi**: tulis `VPS_DEPLOYMENT.md` di repo lokal berisi arsitektur, cara update (`git pull` → build → restart), cara rollback, backup database, lokasi log. Tanpa nilai secret.

## Hal yang sudah diketahui dari BrewCC (supaya tidak terulang)
- Build gagal kalau `packages/ui` punya error type. Selalu build package yang diubah, bukan hanya `apps/web`.
- Token Tinybird harus punya akses baca pipe (lihat poin Tinybird di atas).
- Domain di Cloudflare yang mengarah langsung ke app sebaiknya **DNS only**, kecuali memang sengaja memakai proxy Cloudflare dan header geolokasi sudah dipetakan.
- Ganti domain app berarti semua user logout sekali (cookie per root domain), dan callback OAuth ikut berubah.
- Membuat link baru hanya diizinkan di domain custom yang sudah terverifikasi. Domain default tidak ditawarkan di Create Link (lihat `BREWCC_DOMAIN_ACCESS.md`).

Laporkan progres per langkah dengan ringkas. Di akhir, beri ringkasan: apa yang sudah jalan, apa yang belum, dan apa yang perlu saya lakukan sendiri (DNS, OAuth, pengisian secret).

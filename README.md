# HOSTELIA — Smart Private Hostel Management System

[![React](https://img.shields.io/badge/React-19-2563EB?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-0A0A0A?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Express](https://img.shields.io/badge/Express-4.21-0A0A0A?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![Prisma](https://img.shields.io/badge/Prisma-6-2563EB?style=flat-square&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/Supabase-PostgreSQL-0A0A0A?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-2563EB?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

**HOSTELIA** adalah aplikasi web manajemen dan reservasi **hostel khusus kamar privat** (*private room only*) berbasis monorepo **React (Vite) + Express.js + Prisma (PostgreSQL/Supabase)**. Dilengkapi pembayaran otomatis **Midtrans Snap Sandbox** (*dual verification*), perlindungan *anti-double-booking* berbasis *row-level lock*, panel admin responsif 8 halaman, serta **`Asisten AI`** (**Google Gemini Function Calling**) untuk layanan chatbot FAQ dan rekomendasi kamar secara *real-time*.

---

## Fitur Utama

### Website Tamu (*Desktop & Mobile*)
- **Beranda & Pencarian Cepat** — Hero *slow Ken Burns* + *crossfade*, pencarian tanggal check-in/check-out & jumlah tamu, daftar kamar unggulan, dan fasilitas.
- **Katalog Kamar** — Filter tanggal ketersediaan aktual, kapasitas, rentang harga, fasilitas, pengurutan, *hover zoom*, dan *mini-preview* galeri foto.
- **Detail Kamar** — Galeri multi-foto dengan *crossfade* & *lightbox*, pengecekan ketersediaan otomatis, dan formulir pemesanan (*sticky box* di desktop, *sticky bottom bar* di mobile).
- **Reservasi Anti-Double-Booking** — Menggunakan transaksi PostgreSQL + `SELECT ... FOR UPDATE`, perhitungan harga di server, *lazy-expire*, dan batas waktu bayar **30 menit**.
- **Pembayaran Otomatis (Midtrans Snap)** — Popup **Midtrans Snap**, *countdown* live, verifikasi *webhook* SHA512 (*idempotent*), serta tombol **`Cek Status`** (*fallback sync* server-to-server).
- **Riwayat & Cetak Invoice** — Filter status dengan *sliding active indicator* serta halaman **Invoice** siap cetak / *Save as PDF* (`@media print`).
- **Otentikasi & Profil** — Registrasi, login JWT, dan ubah profil tamu.

### `Asisten AI` (Google Gemini Function Calling)
- Dapat diakses **tanpa login** (via `guestToken`) maupun setelah login (otomatis tertaut ke akun).
- **Widget Floating** di desktop (`380×540px`) dan ***Full-Screen Sheet*** di mobile lewat *Bottom Navigation Bar*.
- Terhubung langsung ke database PostgreSQL melalui 2 *tools*:
  1. `search_available_rooms` — Menyaring kamar aktif & cek overlap tanggal, lalu menampilkan **kartu rekomendasi kamar interaktif** (tombol `Detail` & `Pesan`).
  2. `get_hostel_knowledge` — Membaca profil hostel (`hostel_settings`) & daftar FAQ aktif (`hostel_faqs`) untuk mencegah halusinasi.

### Panel Admin (`/admin`)
- **Dashboard** — 4 KPI utama (`Total Kamar`, `Terisi`, `Reservasi`, `Pendapatan`), grafik batang pendapatan 6 bulan, dan 5 reservasi terbaru.
- **Kamar & Galeri Foto** — CRUD kamar privat, manajemen fasilitas, serta upload/hapus/set-utama foto ke **Supabase Storage** (validasi ukuran maks. 2 MB & *magic bytes* JPG/PNG/WebP).
- **Fasilitas** — CRUD master fasilitas & pemilihan ikon.
- **Reservasi** — Pencarian kode/nama, filter status, proses **Check-in** (input No. KTP/ID), **Check-out**, dan cetak **Invoice**.
- **Pembayaran** — Monitoring transaksi Midtrans & tombol **Sync** manual.
- **FAQ** — CRUD *knowledge base* yang langsung digunakan oleh `Asisten AI`.
- **Laporan** — Filter rentang tanggal, ringkasan pendapatan/reservasi/okupansi, **Export CSV**, dan **Cetak (`@media print`)**.
- **Pengaturan** — Profil hostel, alamat, kontak, jam check-in/out, dan kebijakan umum.

---

## Tech Stack

| Lapisan | Teknologi |
|---|---|
| **Frontend (`client/`)** | React 19, Vite 6, TypeScript, Tailwind CSS v4, React Router v7, TanStack Query v5, Lucide Icons, Playwright |
| **Backend (`server/`)** | Node.js 22+, Express.js, TypeScript, Prisma ORM, Zod, bcryptjs, JSON Web Token (JWT), Helmet, CORS, Rate Limit, Vitest, Supertest |
| **Database & Storage** | Supabase (PostgreSQL + Storage bucket `room-images`) |
| **Payment Gateway** | Midtrans Snap & Core API (Sandbox) — native `fetch` & `crypto` SHA512 |
| **AI Engine** | Google Gemini API (`gemini-3.5-flash-lite`) — *Function Calling* |

---

## Struktur Proyek

```text
hostelia/
├── client/                     # Frontend — React + Vite + TypeScript
│   ├── src/
│   │   ├── components/         # UI primitives, layout, rooms, admin, ai
│   │   ├── context/            # AuthContext
│   │   ├── hooks/              # TanStack Query hooks (rooms, reservations, admin, ai)
│   │   ├── lib/                # API client, formatters, Midtrans Snap loader
│   │   ├── pages/              # auth/, guest/, admin/
│   │   ├── styles/             # tokens.css, motion.css, print.css, index.css
│   │   └── types/              # TypeScript DTO definitions
│   ├── tests/                  # Playwright E2E tests (Desktop & Mobile)
│   ├── .env.example
│   └── vite.config.ts          # Dev server port 5180
│
├── server/                     # Backend — Express.js + Prisma + TypeScript
│   ├── prisma/
│   │   ├── migrations/         # Migrasi PostgreSQL (11 tabel)
│   │   ├── schema.prisma       # Skema database Prisma
│   │   ├── seed.ts             # Entry point seeding
│   │   └── seed-data.ts        # Data seed idempotent
│   ├── src/
│   │   ├── config/             # env, prisma, supabase, midtrans, gemini
│   │   ├── middlewares/        # auth, validate (Zod), upload (multipart), error
│   │   ├── modules/            # auth, rooms, facilities, hostel, reservations, payments, admin, ai
│   │   ├── utils/              # response envelope, date overlap, booking code
│   │   ├── app.ts
│   │   └── index.ts
│   ├── tests/                  # Vitest + Supertest API tests (58 tests)
│   └── .env.example
│
├── .gitignore
├── package.json                # Root helper scripts
└── README.md
```

---

## Panduan Instalasi & Menjalankan Lokal

### Prasyarat
- **Node.js** `v20+` *(disarankan `v22+`)* & `npm`
- Akun **Supabase** (PostgreSQL + Storage bucket publik bernama `room-images`)
- Akun **Midtrans Sandbox** (Server Key & Client Key)
- **Google Gemini API Key**

### 1. Clone Repositori
```bash
git clone https://github.com/nuby911/booking_hostel.git
cd booking_hostel
```

### 2. Install Dependensi
Jalankan satu per satu:
```bash
cd server && npm install
cd ../client && npm install
cd ..
```

### 3. Konfigurasi Environment Variables
Salin file template `.env.example` menjadi `.env` *(jangan pernah commit file `.env` ke Git)*:

```bash
# Backend
cp server/.env.example server/.env

# Frontend
cp client/.env.example client/.env
```

Isi nilai pada `server/.env`:
- `DATABASE_URL` — Supabase **Transaction Pooler** (port `6543`, tambahkan `?pgbouncer=true&sslmode=require&connect_timeout=30`)
- `DIRECT_URL` — Supabase **Session Pooler** (port `5432`, tambahkan `?sslmode=require&connect_timeout=30`)
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET="room-images"`
- `JWT_SECRET` — string acak minimal 32 karakter
- `MIDTRANS_IS_PRODUCTION=false`, `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY` *(opsional: `MIDTRANS_SIGNATURE_KEY` jika dipisah)*
- `GEMINI_API_KEY`, `GEMINI_MODEL="gemini-3.5-flash-lite"`

Isi nilai pada `client/.env`:
- `VITE_API_URL=http://localhost:5000/api`
- `VITE_MIDTRANS_CLIENT_KEY=<Midtrans Client Key Sandbox>`

### 4. Migrasi & Seed Database
```bash
cd server
npx prisma migrate deploy
npx prisma db seed
cd ..
```

### 5. Jalankan Aplikasi (2 Terminal)
```bash
# Terminal 1 — Backend (http://localhost:5000)
npm run dev:server

# Terminal 2 — Frontend (http://localhost:5180)
npm run dev:client
```

---

## Akun Demo (Hasil Seed)

| Peran | Email | Password |
|---|---|---|
| **Admin** | `admin@hostelia.id` | `AdminHostelia123!` |
| **Tamu 1** | `nadia.putri@example.com` | `GuestHostelia123!` |
| **Tamu 2** | `dimas.pratama@example.com` | `GuestHostelia123!` |

---

## Pengujian & Build

```bash
# Typecheck server & client
npm run typecheck

# Unit & API tests backend (Vitest — 58 tests)
npm run test:server

# Production build server & client
npm run build

# E2E browser tests frontend (Playwright)
npm --prefix client run test:e2e
```

---

## Lisensi & Hak Cipta

© 2026 **HOSTELIA**. Seluruh hak cipta dilindungi.

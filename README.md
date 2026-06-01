# Sistem Antrian Teller

Sistem antrian teller berbasis Next.js App Router, PostgreSQL, Prisma, dan SSE realtime. Aplikasi menyediakan halaman publik untuk mengambil nomor antrian, dashboard staff untuk memproses antrian, dan dashboard admin untuk monitoring loket serta laporan harian.

## Requirements

- Node.js 20+
- PostgreSQL, misalnya Neon
- npm

## Setup Lokal

Install dependency:

```bash
npm install
```

Copy contoh environment dan isi nilainya:

```bash
cp .env.example .env
```

Minimal environment:

```env
DATABASE_URL="postgresql://<user>:<password>@<host>/<database>?sslmode=require"
SEED_ADMIN_EMAIL="admin@example.com"
SEED_ADMIN_PASSWORD="<change-me-min-8-chars>"
SEED_STAFF_EMAIL="staff@example.com"
SEED_STAFF_PASSWORD="<change-me-min-8-chars>"
```

Generate Prisma client, jalankan migration, dan seed data awal:

```bash
npm run prisma:generate
npm run prisma:migrate
npm run db:seed
```

Jalankan development server:

```bash
npm run dev
```

Buka `http://localhost:3000`.

## Script

- `npm run dev` - menjalankan server development.
- `npm run build` - build production.
- `npm run start` - menjalankan hasil build production.
- `npm run lint` - menjalankan ESLint.
- `npm run prisma:generate` - generate Prisma client.
- `npm run prisma:migrate` - migration development lokal.
- `npm run prisma:deploy` - apply migration untuk production.
- `npm run db:seed` - seed service, loket, dan akun awal.

## Deploy Vercel

1. Buat project Vercel dari repository GitHub ini.
2. Set environment variables di Vercel:
   - `DATABASE_URL`
   - `SEED_ADMIN_EMAIL`
   - `SEED_ADMIN_PASSWORD`
   - `SEED_STAFF_EMAIL`
   - `SEED_STAFF_PASSWORD`
3. Pastikan database production sudah punya schema:

```bash
npm run prisma:deploy
```

4. Jalankan seed hanya setelah password seed sudah diganti:

```bash
npm run db:seed
```

`postinstall` akan menjalankan `prisma generate`, sehingga Vercel mendapat Prisma client saat install dependency.

## Catatan Keamanan

- Jangan commit `.env` atau file secret lain.
- `.env.example` aman di-commit karena hanya berisi placeholder.
- Gunakan password seed yang kuat dan ganti akun default setelah deploy.
- Jika `DATABASE_URL` pernah masuk Git history, rotate kredensial database sebelum repository dibuat public.

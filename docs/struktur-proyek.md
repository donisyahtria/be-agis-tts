# Struktur repo backend

Repo ini memasang dependency dan menghasilkan Prisma Client sendiri. Backend dapat berjalan tanpa file frontend. APP_ORIGIN hanya berisi alamat frontend yang diizinkan menulis melalui proxy.

```text
backend/
├── src/
│   ├── index.js           # Buka port lokal
│   ├── app.js             # Rangkai Express, ekspor tanpa listen
│   ├── config/, db/       # Environment dan Prisma Client
│   ├── middleware/       # Origin, session/peran, error
│   ├── routes/           # HTTP endpoint dan validasi
│   ├── services/         # Aturan aplikasi serta query/transaksi
│   ├── validations/      # Schema input Zod
│   └── utils/            # Password, profil publik, error
├── api/index.js           # Adapter function Vercel
├── public/robots.txt      # Aset minimum deployment backend
├── prisma/                # Satu schema PostgreSQL, migrasi, seed
├── scripts/               # Validasi URL PostgreSQL dan schema terisolasi untuk tes browser
├── tests/                 # Integrasi API
├── docs/                  # Alur, struktur, deploy
├── .env.example, .gitignore
├── .prettierrc.json, .prettierignore
└── package.json, package-lock.json, vercel.json
```

Request masuk ke app.js, diperiksa Origin/session, diarahkan router, divalidasi schema, lalu service menjalankan aturan dan query melalui Prisma. Profil/data dibatasi di backend sebelum dikirim ke browser. Frontend tidak menentukan userId pemilik data belajar.

Kontrak tetap memakai `/api/auth`, `/api/state`, `/api/student`, `/api/school`, `/api/messages`, dan `/api/account`. Pemisahan repo tidak mengubah bentuk data atau aturan akses. PostgreSQL lokal/produksi disiapkan lewat migrasi dan seed pada database tujuan; tes memakai schema acak tersendiri.

Frontend mengakses domainnya sendiri; proxy frontend meneruskan request ke domain backend ini. Di Vercel, api/index.js menjalankan Express yang sama dengan tes/lokal tanpa membuka port sendiri. Untuk menambah fitur backend, daftarkan route, schema, dan service; perbarui schema.prisma dan buat migrasi baru jika model berubah. Lihat [alur backend](alur-backend.md).

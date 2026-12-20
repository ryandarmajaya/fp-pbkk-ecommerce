# Tokoloka: E-commerce Marketplace Dashboard

**Isi:** [Tentang](#1-tentang-proyek) · [Struktur](#2-struktur) · [Arsitektur](#3-arsitektur) · [Database](#4-skema-database) · [Autentikasi](#5-autentikasi-dan-token) · [Backend](#6-backend) · [Design API](#7-design-api) · [Frontend](#8-frontend) · [Menjalankan](#9-menjalankan) · [User story](#10-user-story) · [Keputusan desain](#11-keputusan-desain) · [Testing](#12-testing) · [Ketentuan FP](#13-ketentuan-teknis-fp) · [Dokumentasi](#14-dokumentasi)

## 1. Tentang proyek

Tokoloka adalah marketplace: banyak penjual berjualan di satu tempat, dan pembeli bisa berbelanja dari beberapa toko dalam satu kali checkout.

| Role | Yang bisa dilakukan |
|---|---|
| **Pembeli** (CUSTOMER) | Mencari produk, mengisi keranjang, checkout, memantau dan membatalkan pesanan |
| **Penjual** (SELLER) | Mengelola produk, gambar, dan stok; memproses pesanan; melihat dashboard penjualan |
| **Admin** (ADMIN) | Mengelola user dan kategori, menjalankan job email |

Pengunjung yang belum login tetap bisa melihat katalog dan detail produk.

## 2. Struktur

```
ecommerce/
├─ backend/
│  ├─ prisma/            schema, migrasi, data demo
│  ├─ src/
│  │  ├─ auth/           daftar, login, token, guard
│  │  ├─ products/       katalog, produk, gambar, stok
│  │  ├─ cart/           keranjang
│  │  ├─ orders/         checkout dan alur status
│  │  ├─ dashboard/      laporan penjualan
│  │  ├─ mail/  jobs/    email dan jadwal
│  │  ├─ admin/  categories/  users/
│  │  └─ common/  config/  prisma/  storage/
│  └─ test/              E2E
├─ frontend/src/         pages, components, context, lib, styles
├─ docs/screenshots/     tangkapan layar aplikasi
├─ docker-compose.yml    PostgreSQL dan Mailpit
└─ youtube.link          tautan video presentasi
```

## 3. Arsitektur

```mermaid
flowchart LR
  B["Browser<br/>Next.js, port 3001"] -->|"HTTP JSON + token"| A["API NestJS<br/>port 3000"]
  A -->|Prisma| D[("PostgreSQL<br/>port 5432")]
  A -->|Multer| F["Folder uploads/"]
  A -->|Nodemailer| M["Mailpit<br/>port 8025"]
  C["Cron"] --> A
```

| Bagian | Teknologi | Alasan |
|---|---|---|
| Backend | NestJS 11 | Struktur modul, guard, dan DTO memisahkan akses, validasi, dan logika |
| Database | PostgreSQL 17 + Prisma 7 | Butuh transaksi untuk stok dan `date_trunc` untuk laporan |
| Login | Passport JWT + refresh token | Request diperiksa lewat token, sesi tetap bisa dicabut |
| Frontend | Next.js 16 (Pages Router), Bootstrap 5, Recharts | Alamat halaman mengikuti nama file |
| Email dan jadwal | Nodemailer, `@nestjs/schedule` | Notifikasi pesanan dan laporan mingguan |
| Testing | Jest + Supertest | Menguji API lewat HTTP seperti client sungguhan |

## 4. Skema database

```mermaid
erDiagram
  User ||--o{ RefreshToken : punya
  User ||--o{ Product : menjual
  User ||--o{ CartItem : menyimpan
  User ||--o{ Order : "membeli (customerId)"
  User ||--o{ Order : "menerima (sellerId)"
  Category ||--o{ Product : mengelompokkan
  Product ||--o{ ProductImage : punya
  Product ||--o{ StockMovement : tercatat
  Product ||--o{ CartItem : ""
  Product ||--o{ OrderItem : ""
  Order ||--|{ OrderItem : berisi
  Order ||--o{ OrderStatusHistory : riwayat
  Order ||--o{ StockMovement : memicu

  User {
    uuid id PK
    string email UK
    string name
    string password "bcrypt"
    Role role "CUSTOMER | SELLER | ADMIN"
    string storeName "seller"
    boolean emailNotifications
  }
  Category {
    uuid id PK
    string name UK
    string code UK "3 huruf, awalan SKU"
  }
  Product {
    uuid id PK
    string sku UK
    string name
    int price "rupiah"
    int stock
    boolean isAvailable
    int soldCount
    datetime lowStockAlertedAt
    datetime deletedAt "soft delete"
  }
  StockMovement {
    uuid id PK
    int change
    int stockAfter
    StockReason reason
  }
  Order {
    uuid id PK
    string orderNumber UK
    uuid checkoutId "satu checkout = beberapa order"
    OrderStatus status
    int total
    string shippingAddress
  }
  OrderItem {
    uuid id PK
    string productName "salinan"
    int unitPrice "salinan"
    int quantity
    int subtotal
  }
```

- **`Order` punya dua hubungan ke `User`:** `customerId` adalah pembeli, `sellerId` adalah penjual.
- **Satu order untuk satu penjual.** Checkout dari dua toko menghasilkan dua order dengan `checkoutId` yang sama.
- **`OrderItem` menyalin nama dan harga,** jadi riwayat tidak berubah saat produk diedit.

## 5. Autentikasi dan token

| | Access token | Refresh token |
|---|---|---|
| Kegunaan | Mengakses API | Meminta access token baru |
| Masa berlaku | 15 menit | 7 hari |
| Disimpan di browser | Memori JavaScript | Cookie `httpOnly`, hanya dikirim ke `/auth` |
| Dicatat di database | Tidak | Ya, hanya hash SHA-256 |

```mermaid
sequenceDiagram
  participant F as Frontend
  participant A as API
  participant D as Database
  F->>A: POST /auth/login
  A->>D: cocokkan password (bcrypt), simpan hash refresh token
  A-->>F: access token (body) + refresh token (cookie)
  F->>A: request biasa + access token
  A-->>F: data
  Note over F,A: 15 menit kemudian
  F->>A: request + access token kedaluwarsa
  A-->>F: 401
  F->>A: POST /auth/refresh (cookie)
  A->>D: cabut refresh token lama, simpan hash refresh token baru
  A-->>F: access token baru (body) + refresh token baru (cookie)
  F->>A: ulangi request tadi + access token baru
```

- **Dua token dengan tugas berbeda.** Access token berumur pendek supaya tidak lama berguna kalau dicuri. Refresh token membuat pengguna tidak perlu login ulang setiap 15 menit.
- **Rotasi:** setiap refresh token hanya bisa dipakai sekali, lalu diganti.
- **Logout** mencabut refresh token di database. Access token yang tersisa habis sendiri, paling lama 15 menit.
- **Role dibaca ulang dari database** di setiap request, jadi perubahan role langsung berlaku.

## 6. Backend

Backend dibuat dengan NestJS. Kodenya dibagi per fitur, dan setiap request melewati tahap yang sama.

### Modul

| Kelompok | Modul |
|---|---|
| Akun | `auth`, `users`, `admin` |
| Toko | `products`, `categories`, `dashboard` |
| Belanja | `cart`, `orders` |
| Email dan jadwal | `mail` mengirim email, `jobs` menjalankan laporan mingguan dan pengecekan stok harian |

### Alur request

```mermaid
flowchart LR
  R[Request] --> M["Middleware<br/>Helmet, cookie, CORS"]
  M --> J["JwtAuthGuard<br/>cek login"]
  J --> G["RolesGuard<br/>cek role"]
  G --> P["ValidationPipe<br/>cek data"]
  P --> C[Controller] --> S[Service] --> DB[(Database)]
  J -.->|gagal| E1[401]
  G -.->|gagal| E2[403]
  P -.->|gagal| E3[400]
```

| Tahap | Tugas | Kalau gagal |
|---|---|---|
| Middleware | Memasang header keamanan, membaca cookie, dan mengatur CORS | - |
| `JwtAuthGuard` | Memeriksa access token | 401 |
| `RolesGuard` | Memeriksa role | 403 |
| `ValidationPipe` | Mencocokkan isi request dengan DTO, misalnya harga minimal Rp100 | 400 |
| Controller | Meneruskan request ke service | - |
| Service | Menjalankan logika bisnis dan mengakses database lewat Prisma | 400, 403, 404, atau 409 |

- Kedua guard dipasang dengan satu decorator, misalnya `@Auth('SELLER')`. Endpoint publik tidak memakainya.
- Upload gambar punya satu tahap tambahan sebelum validasi, yaitu Multer.

## 7. Design API

Ada 46 endpoint REST. Prinsip yang dipakai:

1. **Alamat berisi kata benda, aksi ditentukan method.** `GET /products` membaca, `POST /cart/items` menambah, `PATCH` mengubah sebagian, `DELETE` menghapus.
2. **Dipisah menurut sudut pandang.** `/orders` berisi pesanan yang dibeli, `/seller/orders` berisi pesanan yang masuk ke toko.
3. **Semua daftar berbentuk sama:** `{ data, meta: { page, limit, total, totalPages } }`.
4. **Data sensitif tidak diterima dari client.** Harga, total, pemilik, dan SKU ditentukan server.
5. **Status HTTP konsisten,** seperti tabel di bawah.

| Status | Artinya di API ini |
|---|---|
| 200 / 201 / 204 | Berhasil / data dibuat / berhasil tanpa isi |
| 400 | Data tidak sesuai aturan |
| 401 | Belum login atau token tidak valid |
| 403 | Role salah, atau data milik orang lain |
| 404 | Data tidak ditemukan |
| 409 | Bentrok dengan keadaan data: stok kurang, email kembar, atau status tidak boleh berpindah |
| 413 | File lebih dari 5 MB |

### Daftar endpoint

Dikelompokkan menurut siapa yang boleh mengaksesnya.

| Akses | Siapa yang bisa | Kalau bukan |
|---|---|---|
| 🌐 **Publik** | Siapa saja, tanpa login | - |
| 🔑 **Semua yang login** | Pembeli, penjual, dan admin | 401 |
| 🛒 **Hanya pembeli** | Role CUSTOMER, untuk keranjang dan pesanannya sendiri | Belum login 401. Role lain atau pesanan orang lain 403 |
| 🏪 **Hanya penjual** | Role SELLER, untuk produk dan pesanan tokonya sendiri | Belum login 401. Role lain atau milik toko lain 403 |
| 🔧 **Hanya admin** | Role ADMIN | Belum login 401. Role lain 403 |

#### 🌐 Publik

| Method | Alamat | Fungsi |
|---|---|---|
| GET | `/` | Cek API hidup |
| POST | `/auth/register` | Daftar akun |
| POST | `/auth/login` | Masuk |
| POST | `/auth/refresh` | Minta token baru, butuh cookie refresh token |
| POST | `/auth/logout` | Keluar dan mencabut refresh token |
| GET | `/products` | Katalog. Filter: `search`, `categoryId`, `sellerId`, `minPrice`, `maxPrice`, `inStock`, `sort` (newest, price, popular), `order`, `page`, `limit` |
| GET | `/products/:id` | Detail produk |
| GET | `/categories` | Daftar kategori |

Gambar produk juga publik, di `/uploads/<nama-file>`.

#### 🔑 Semua yang login

| Method | Alamat | Fungsi |
|---|---|---|
| GET | `/auth/me` | Data diri |
| PATCH | `/users/me` | Ubah profil |

#### 🛒 Hanya pembeli

| Method | Alamat | Fungsi |
|---|---|---|
| GET | `/cart` | Isi keranjang |
| POST | `/cart/items` | Tambah barang |
| PATCH | `/cart/items/:productId` | Ubah jumlah |
| DELETE | `/cart/items/:productId` | Hapus satu barang |
| DELETE | `/cart` | Kosongkan keranjang |
| POST | `/orders/checkout` | Buat pesanan |
| GET | `/orders` | Riwayat pesanan. Filter: `status`, `from`, `to`, `page`, `limit` |
| GET | `/orders/:id` | Detail pesanan |
| POST | `/orders/:id/cancel` | Batalkan pesanan yang belum diproses |

#### 🏪 Hanya penjual

| Method | Alamat | Fungsi |
|---|---|---|
| GET | `/seller/products` | Daftar produk sendiri |
| POST | `/seller/products` | Tambah produk |
| GET | `/seller/products/:id` | Detail produk |
| PATCH | `/seller/products/:id` | Ubah produk |
| DELETE | `/seller/products/:id` | Hapus produk |
| PATCH | `/seller/products/:id/stock` | Tambah atau kurangi stok |
| PATCH | `/seller/products/:id/availability` | Tandai dijual atau habis |
| GET | `/seller/products/:id/stock-movements` | Riwayat stok |
| POST | `/seller/products/:id/images` | Upload gambar (multipart `images`) |
| PATCH | `/seller/products/:id/images/:imageId` | Ubah urutan gambar |
| DELETE | `/seller/products/:id/images/:imageId` | Hapus gambar |
| GET | `/seller/orders` | Pesanan masuk. Filter: `status`, `from`, `to`, `search`, `page`, `limit` |
| GET | `/seller/orders/:id` | Detail pesanan |
| PATCH | `/seller/orders/:id/status` | Ubah status pesanan |
| GET | `/seller/dashboard/summary` | Angka ringkasan |
| GET | `/seller/dashboard/sales` | Grafik penjualan: `granularity` (day, week, month), `from`, `to` |
| GET | `/seller/dashboard/top-products` | Produk terlaris: `limit`, `days` |
| GET | `/seller/dashboard/status-breakdown` | Jumlah pesanan per status |
| GET | `/seller/dashboard/low-stock` | Produk dengan stok menipis |

#### 🔧 Hanya admin

| Method | Alamat | Fungsi |
|---|---|---|
| GET | `/admin/users` | Daftar pengguna. Filter: `search`, `role`, `page`, `limit` |
| PATCH | `/admin/users/:id/role` | Ganti role |
| DELETE | `/admin/users/:id` | Hapus pengguna |
| POST | `/categories` | Tambah kategori |
| PATCH | `/categories/:id` | Ubah kategori |
| DELETE | `/categories/:id` | Hapus kategori |
| POST | `/admin/jobs/weekly-report` | Kirim laporan mingguan sekarang |
| POST | `/admin/jobs/low-stock` | Cek stok menipis sekarang |

## 8. Frontend

| Folder | Isi |
|---|---|
| `pages/` | Halaman. Nama file menjadi alamat, misalnya `pages/cart.tsx` menjadi `/cart` |
| `components/` | Bagian tampilan yang dipakai ulang, misalnya `ProductCard` dan `Pagination` |
| `context/` | Data bersama: `AuthContext` (pengguna) dan `CartContext` (keranjang) |
| `lib/` | Fungsi bantu: pengirim request, format rupiah, dan tipe data |
| `styles/` | Warna, tampilan, dan mode gelap |

Alur data di setiap halaman:

```
halaman → useApi(alamat) → api() → fetch ke backend → data → tampilan
```

- **Semua request lewat `lib/api.ts`,** yang menempelkan token dan memperbaruinya otomatis saat mendapat 401.
- **`useApi`** mengambil data setiap kali alamatnya berubah, misalnya saat filter diganti.
- **`RequireAuth`** mengatur halaman mana yang butuh login. Ini hanya untuk tampilan; keamanan sebenarnya ada di guard backend.

## 9. Menjalankan

Kebutuhan: Node.js 24, pnpm, dan Docker.

```bash
# 1. PostgreSQL + Mailpit (sekaligus membuat database ecommerce_test)
docker compose up -d

# 2. Backend
cd backend
pnpm install
cp .env.example .env              # isi JWT_ACCESS_SECRET, mis. dari: openssl rand -hex 48
cp .env.test.example .env.test
pnpm prisma generate              # buat Prisma Client
pnpm prisma migrate deploy        # buat tabel
pnpm db:seed                      # data demo (menghapus isi database dev)
pnpm start:dev                    # http://localhost:3000

# 3. Frontend (terminal lain)
cd frontend
pnpm install
cp .env.example .env.local
pnpm dev                          # http://localhost:3001
```

Email yang terkirim bisa dilihat di <http://localhost:8025>.

### Akun demo

Password semua akun: `Password123`

| Email | Role | Keterangan |
|---|---|---|
| `admin@tokoloka.local` | ADMIN | kelola user, kategori, job email |
| `jaya@tokoloka.local` | SELLER | Jaya Elektronik: 15 produk, beberapa stok menipis |
| `nusantara@tokoloka.local` | SELLER | Dapur & Busana Nusantara: 15 produk |
| `andi@tokoloka.local` | CUSTOMER | punya riwayat pesanan dan isi keranjang |
| `bunga@tokoloka.local` | CUSTOMER | punya riwayat pesanan |

Seed membuat 5 kategori, 30 produk bergambar, dan sekitar 100 pesanan dalam 60 hari terakhir dengan status beragam. Hasilnya selalu sama karena random-nya memakai seed tetap. Gambar produk (dua sudut per produk) ada di `backend/prisma/seed-images/`.

## 10. User story

Nomor story mengikuti dokumen FP.

### 🏪 Penjual

**Story 1: Sebagai penjual, saya ingin mengelola produk (CREATE)**
- Nama, deskripsi, dan harga produk
- Kategori (misalnya Elektronik, Fashion, Makanan)
- Jumlah stok
- Upload gambar produk (beberapa gambar per produk)
- SKU (kode unik produk) dibuat otomatis

**Story 5: Sebagai penjual, saya ingin mengelola pesanan (UPDATE)**
- Melihat semua pesanan untuk produk saya
- Mengubah status pesanan (diproses, dikirim, diterima)
- Melihat detail pesanan (pembeli, produk, jumlah, total)

**Story 7: Sebagai penjual, saya ingin melihat dashboard penjualan (READ)**
- Total pendapatan dan jumlah pesanan (harian, mingguan, bulanan)
- Tren penjualan dari waktu ke waktu (grafik)
- Produk terlaris
- Peringatan produk dengan stok menipis
- Jumlah pesanan per status (menunggu, dikirim, dan lainnya)

**Story 8: Sebagai penjual, saya ingin mengelola stok produk (UPDATE)**
- Mengubah jumlah stok
- Menandai produk habis
- Menerima peringatan saat stok menipis (< 10 unit)

### 🛒 Pembeli

**Story 2: Sebagai pembeli, saya ingin melihat dan mencari produk (READ, Search & Filtering)**
- Melihat semua produk dengan pagination
- Mencari berdasarkan nama atau deskripsi produk
- Memfilter berdasarkan kategori, rentang harga, dan ketersediaan
- Mengurutkan berdasarkan harga, terbaru, dan terpopuler

**Story 3: Sebagai pembeli, saya ingin memasukkan produk ke keranjang (CREATE)**
- Memilih produk dan jumlahnya
- Melihat keranjang beserta total harga
- Mengubah jumlah atau menghapus barang dari keranjang

**Story 4: Sebagai pembeli, saya ingin membuat pesanan (CREATE)**
- Checkout dari keranjang
- Mengisi alamat pengiriman
- Konfirmasi pesanan dengan nomor pesanan
- Status pesanan: menunggu, diproses, dikirim, diterima, dibatalkan

**Story 6: Sebagai pembeli, saya ingin melihat riwayat pesanan (READ)**
- Melihat semua pesanan lama dengan pagination
- Melihat detail dan status pesanan
- Memfilter berdasarkan status atau rentang tanggal

### 👥 Penjual dan pembeli

**Story 9: Sebagai pengguna, saya ingin mengubah atau menghapus data saya (UPDATE & DELETE)**
- Penjual bisa mengubah dan menghapus produknya
- Pembeli bisa membatalkan pesanan yang masih menunggu

**Story 10: Sebagai pengguna, saya ingin menerima notifikasi email (Email)**
- Pembeli: konfirmasi pesanan
- Pembeli: perubahan status pesanan (dikirim, diterima)
- Penjual: pemberitahuan pesanan baru
- Penjual: peringatan stok menipis
- Penjual: ringkasan penjualan mingguan

## 11. Keputusan desain

| Bagian | Keputusan | Alasan |
|---|---|---|
| Pengurangan stok | Dikurangi dengan syarat `stock >= jumlah` di dalam transaksi | Kalau dua orang membeli stok terakhir bersamaan, satu berhasil dan satu mendapat 409. Stok tidak pernah minus |
| Perubahan status | Hanya berhasil kalau status di database belum berubah | Penjual dan pembeli yang mengubah status bersamaan tidak bisa sama-sama berhasil |
| Pembagian order | Satu order untuk satu penjual | Setiap toko memproses bagiannya sendiri |
| Harga di order | `OrderItem` menyimpan nama dan harga saat checkout | Riwayat tidak berubah saat harga diedit |
| Penghapusan produk | Soft delete dengan kolom `deletedAt` | Produk masih dirujuk riwayat pesanan |
| Tipe data harga | `Int` dalam rupiah | Tidak ada galat pembulatan desimal |
| Status diterima | Ditandai oleh penjual | Mengikuti user story 5, dan aplikasi tidak terhubung ke kurir |
| Nama file gambar | UUID buatan server | File tidak saling menimpa dan path tidak bisa disisipi |

**Batasan yang disengaja:** belum ada pembayaran sungguhan, ongkos kirim, atau konfirmasi penerimaan oleh pembeli.

## 12. Testing

```bash
cd backend
pnpm test          # unit test
pnpm test:e2e      # E2E (memakai database ecommerce_test)
pnpm test:cov      # unit + E2E + laporan coverage
```

| | Jumlah | Yang diuji |
|---|---|---|
| Unit test | 51 | Aturan status, SKU, query katalog, waktu WIB, isi email |
| E2E test | 136 | Endpoint lewat HTTP dengan database sungguhan |

| Coverage | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| Hasil | 98,58% | 84,06% | 96,79% | 98,9% |
| Minimal | 70% | 70% | 70% | 70% |

Database tes terpisah dari database development dan dikosongkan sebelum tes, sedangkan email diganti tiruan.

Skenario penting:

- Dua checkout bersamaan untuk stok terakhir: satu 201, satu 409, stok akhir 0.
- Seller memproses pesanan dan customer membatalkannya pada saat bersamaan: hanya satu perubahan yang berhasil.
- Semua transisi status yang tidak sah ditolak dengan 409. Pembatalan mengembalikan stok dan jumlah terjual.
- Harga produk diubah setelah dipesan: harga di pesanan tetap.
- Angka dashboard dicocokkan dengan data yang hasilnya sudah diketahui, termasuk pesanan pukul 23.30 dan 00.30 WIB yang harus masuk ke hari yang benar.
- Upload: tipe salah atau isi palsu → 400, lebih dari 5 MB → 413, lebih dari 8 gambar → 400, file yang ditolak tidak tertinggal di disk.
- Akses: seller A ke produk/pesanan seller B → 403, customer ke `/seller/*` → 403, tanpa token → 401.
- Input ekstrem (`test/edge-cases.e2e-spec.ts`): tanggal yang tidak ada, `null` saat edit, angka raksasa, dan karakter NUL → 400, bukan 500. Dashboard tetap benar untuk omzet di atas Rp2,147 miliar (batas integer 32-bit); satu pesanan dibatasi Rp2 miliar per toko.

## 13. Ketentuan teknis FP

| Ketentuan | Implementasi | Letak kode (`backend/src/`) |
|---|---|---|
| Registrasi aman | Validasi email dan password kuat, hash bcrypt, email kembar ditolak | `auth/dto/register.dto.ts`, `auth/auth.service.ts` |
| JWT dan refresh token | Access token 15 menit, refresh token 7 hari dengan rotasi | `auth/auth.service.ts` |
| Pembatasan akses | `@Auth()` untuk role, pemeriksaan pemilik di service | `auth/guards/`, `auth/decorators/` |
| CORS | Hanya menerima alamat frontend | `app.setup.ts` |
| Validasi input | DTO, dan field tidak dikenal ditolak | `*/dto/` |
| SQL injection | Query berparameter lewat Prisma | `*.service.ts` |
| XSS | React meng-escape tampilan, isi email di-escape, header Helmet | `mail/mail.service.ts`, `app.setup.ts` |
| Upload file | Tipe, ekstensi, dan isi file diperiksa; maksimal 5 MB dan 8 gambar per produk | `products/upload.options.ts`, `products/file-signature.ts` |
| Search, filter, halaman | Parameter divalidasi lalu diubah menjadi query | `products/product-query.ts` |
| E2E dan coverage 70% | 136 tes E2E, batas minimal dipasang di konfigurasi | `backend/test/`, `backend/jest.config.js` |

## 14. Dokumentasi

Tangkapan layar aplikasi dengan data demo.

### 🌐 Pengunjung

| Katalog dengan pencarian dan filter | Detail produk |
|---|---|
| ![Katalog dengan pencarian dan filter](docs/screenshots/katalog.jpg) | ![Detail produk](docs/screenshots/detail-produk.jpg) |

| Pendaftaran sebagai penjual | Mode gelap |
|---|---|
| ![Pendaftaran sebagai penjual](docs/screenshots/daftar.jpg) | ![Mode gelap](docs/screenshots/mode-gelap.jpg) |

### 🛒 Pembeli

| Keranjang, dikelompokkan per toko | Checkout dan alamat pengiriman |
|---|---|
| ![Keranjang, dikelompokkan per toko](docs/screenshots/keranjang.jpg) | ![Checkout dan alamat pengiriman](docs/screenshots/checkout.jpg) |

| Pesanan berhasil, dipecah per toko | Email konfirmasi pesanan di Mailpit |
|---|---|
| ![Pesanan berhasil, dipecah per toko](docs/screenshots/pesanan-berhasil.jpg) | ![Email konfirmasi pesanan di Mailpit](docs/screenshots/email.jpg) |

| Riwayat pesanan dengan filter | Detail dan riwayat status pesanan |
|---|---|
| ![Riwayat pesanan dengan filter](docs/screenshots/riwayat-pesanan.jpg) | ![Detail dan riwayat status pesanan](docs/screenshots/detail-pesanan.jpg) |

### 🏪 Penjual

| Daftar produk | Tambah produk |
|---|---|
| ![Daftar produk](docs/screenshots/produk-penjual.jpg) | ![Tambah produk](docs/screenshots/tambah-produk.jpg) |

| Gambar, stok, dan riwayat stok | Pesanan masuk |
|---|---|
| ![Gambar, stok, dan riwayat stok](docs/screenshots/edit-produk.jpg) | ![Pesanan masuk](docs/screenshots/pesanan-masuk.jpg) |

| Memproses pesanan | Dashboard penjualan |
|---|---|
| ![Memproses pesanan](docs/screenshots/proses-pesanan.jpg) | ![Dashboard penjualan](docs/screenshots/dashboard.jpg) |

### 🔧 Admin

| Kelola user dan role | Kelola kategori |
|---|---|
| ![Kelola user dan role](docs/screenshots/admin-pengguna.jpg) | ![Kelola kategori](docs/screenshots/admin-kategori.jpg) |

| Menjalankan job email |  |
|---|---|
| ![Menjalankan job email](docs/screenshots/admin-job.jpg) |  |

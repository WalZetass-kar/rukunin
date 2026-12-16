# 04 — API Specification (Initial)

## 1. Konvensi

- Base path: `/api/v1`
- Format: JSON
- Transport: HTTPS
- Authentication: Bearer access token
- Pagination: `page`, `page_size`
- Timestamp: ISO 8601 UTC
- Uang: string decimal dalam JSON untuk menghindari pembulatan floating point.
- Tenant context ditentukan dari membership aktif, bukan dari `tenant_id` bebas di request body.

Contoh response error:

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "You do not have permission to perform this action.",
    "request_id": "req_..."
  }
}
```

## 2. Auth

| Method | Endpoint | Keterangan |
|---|---|---|
| POST | `/auth/register-admin` | Registrasi pengurus awal / buat tenant |
| POST | `/auth/login` | Login nomor telepon dan password |
| POST | `/auth/refresh` | Refresh token |
| POST | `/auth/logout` | Cabut refresh token |
| GET | `/auth/me` | Profil dan membership pengguna |
| POST | `/auth/password/forgot` | Memulai reset password |
| POST | `/auth/password/reset` | Menyelesaikan reset password |

## 3. Tenant dan membership

| Method | Endpoint | Role |
|---|---|---|
| GET | `/tenant` | Semua anggota aktif |
| PATCH | `/tenant` | Ketua RT |
| GET | `/memberships` | Ketua RT |
| PATCH | `/memberships/{id}/role` | Ketua RT |
| POST | `/invitations` | Ketua RT / petugas yang diizinkan |
| POST | `/invitations/validate` | Publik, rate limited |
| POST | `/join-requests` | Calon warga |
| POST | `/join-requests/{id}/approve` | Ketua RT |
| POST | `/join-requests/{id}/reject` | Ketua RT |

## 4. Warga dan rumah tangga

| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/households` | Daftar rumah dengan pagination |
| POST | `/households` | Tambah rumah |
| GET | `/households/{id}` | Detail rumah |
| PATCH | `/households/{id}` | Ubah data rumah |
| GET | `/residents` | Daftar warga |
| POST | `/residents` | Tambah warga |
| PATCH | `/residents/{id}` | Ubah data warga |
| POST | `/residents/import` | Import CSV setelah validasi |
| GET | `/residents/me` | Profil warga yang login |

## 5. Iuran dan invoice

| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/cash-accounts` | Daftar akun kas |
| POST | `/cash-accounts` | Buat akun kas |
| GET | `/fee-types` | Daftar jenis iuran |
| POST | `/fee-types` | Buat jenis iuran |
| PATCH | `/fee-types/{id}` | Ubah konfigurasi iuran |
| POST | `/invoices/generate` | Generate invoice untuk periode |
| GET | `/invoices` | Daftar invoice dengan filter |
| GET | `/invoices/{id}` | Detail invoice |
| POST | `/invoices/{id}/cancel` | Batalkan dengan alasan dan audit |
| GET | `/resident/invoices` | Invoice milik rumah tangga warga |

## 6. Pembayaran dan ledger

| Method | Endpoint | Keterangan |
|---|---|---|
| POST | `/payments` | Catat pembayaran |
| GET | `/payments` | Daftar pembayaran |
| GET | `/payments/{id}` | Detail pembayaran |
| POST | `/payments/{id}/verify` | Verifikasi pembayaran |
| POST | `/payments/{id}/reject` | Tolak pembayaran dengan alasan |
| POST | `/payments/{id}/reverse` | Reversal pembayaran terverifikasi |
| GET | `/ledger/entries` | Daftar transaksi kas |
| GET | `/ledger/balances` | Saldo per akun kas |
| POST | `/expenses` | Buat pengeluaran |
| POST | `/expenses/{id}/submit` | Ajukan persetujuan |
| POST | `/expenses/{id}/approve` | Setujui pengeluaran |
| POST | `/expenses/{id}/reject` | Tolak pengeluaran |
| POST | `/expenses/{id}/post` | Posting ke ledger |

## 7. Laporan dan pengumuman

| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/reports/summary` | Ringkasan periode |
| GET | `/reports/cash-flow` | Arus kas |
| GET | `/reports/arrears` | Tunggakan |
| GET | `/reports/export?format=pdf` | Ekspor PDF |
| GET | `/reports/export?format=csv` | Ekspor CSV |
| GET | `/announcements` | Daftar pengumuman |
| POST | `/announcements` | Buat pengumuman |
| PATCH | `/announcements/{id}` | Ubah pengumuman |

## 8. Contoh request pembayaran

```json
{
  "household_id": "uuid",
  "amount": "50000.00",
  "channel": "cash",
  "paid_at": "2026-12-11T10:00:00Z",
  "allocations": [
    {
      "invoice_id": "uuid",
      "amount": "30000.00"
    },
    {
      "invoice_id": "uuid",
      "amount": "20000.00"
    }
  ],
  "note": "Pembayaran dua jenis iuran"
}
```

Header untuk idempotency:
`Idempotency-Key: <unique-client-generated-key>`

## 9. Aturan API

- Semua endpoint tenant-scoped memeriksa tenant context.
- Filter, sorting, dan pagination divalidasi.
- Batasi ukuran upload dan jenis file.
- Rate limit login, reset password, dan validasi invitation.
- Endpoint verifikasi dan reversal hanya dapat dipanggil role yang berwenang.
- Dokumentasi OpenAPI FastAPI harus diperbarui bersamaan dengan perubahan endpoint.

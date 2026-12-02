# Layes Konsultan: ruang kerja konsultan pajak

Frontend React untuk staf konsultan Layes yang menangani banyak klien. Data dibaca langsung dari Odoo lewat
modul `l10n_id_layes_consultant` di repo `layes-tax` di sebelah folder ini (lihat
[../layes-tax/docs/api-konsultan.md](../layes-tax/docs/api-konsultan.md)). Satu company Odoo = satu klien.

| Layar | Isi |
|---|---|
| Semua klien | Status setor **dan lapor** PPN, PPh 21, PPh 23 dan PPh 4(2) tiap klien untuk masa terpilih, panel **Perlu perhatian** (terlambat setor/lapor, jatuh tempo ≤ 7 hari, dokumen draft), kartu tenggat setor/lapor |
| Klien → Ringkasan | Kewajiban masa (setor + lapor, tombol **Tandai lapor**), kas & bank / piutang / hutang hari ini, grafik pendapatan vs biaya, **catatan tim** |
| Klien → Pajak & lapor SPT | **Checklist lapor SPT** setahun (tanggal lapor, BPE, NTPN, bukti PDF/JPG; "dipantau sejak" supaya masa sebelum klien dikelola di aplikasi tidak dihitung terlambat), Rekap PPN, PPh 21, **PPh 21 per karyawan + 1721-A1** (grup HR), Kredit pajak PPh 22/23/25 |
| Klien → Laporan keuangan | Neraca, Laba Rugi, Perubahan Modal, Arus Kas, Rasio, PPh Final, Koreksi Fiskal & PPh Badan; unduh PDF/Excel; klik akun → buku besar |
| Klien → Neraca saldo | Neraca saldo per periode, klik akun → buku besar |
| Klien → Piutang & hutang | **Umur piutang/hutang** per mitra & dokumen per tanggal mana pun, ekspor Excel |
| Klien → Aset tetap | **Penyusutan komersial vs fiskal** per aset, nilai buku, selisih (koreksi), ekspor lampiran penyusutan |
| Klien → Dokumen | **Dokumen draft & terbaru** (filter jenis, cari, halaman), tautan "Odoo" untuk memposting/mengubah |
| Klien → Koreksi fiskal | Tambah/ubah/hapus koreksi manual, hitung otomatis, perhitungan PPh Badan sampai PPh 29 |
| Header klien | **Tutup buku**: kunci pajak / kunci semua entri (Accounting Administrator) |
| Asisten AI (opsional) | **Isi dari bukti**: di dialog lapor SPT, bukti lapor yang diunggah dibaca AI untuk mengisi tanggal lapor, BPE, NTPN, tanggal setor; masa/jenis SPT/NPWP yang tidak cocok diberi peringatan. **Draf pengingat** (Ringkasan): pesan WhatsApp/email ke klien dari setoran & lapor SPT yang belum beres. Keduanya hanya mengusulkan; staf memeriksa lalu menyimpan/mengirim. Tampil bila server punya `ANTHROPIC_API_KEY` atau `OPENAI_API_KEY` (lihat `../layes-tax/.env.example`) |
| Riwayat AI (sidebar, Bookkeeper ke atas) | Semua permintaan AI (berhasil, gagal, ditolak batas) dengan isian/draf aslinya, pemakaian hari ini vs **batas harian per staf**; Accounting Administrator melihat semua staf dan mengubah batasnya |

Notifikasi (lonceng & panel dashboard) dihitung dari data Odoo saat dibuka; status "sudah dibaca" disimpan di browser per pengguna.
Data lapor SPT, bukti lapor dan catatan tim disimpan di Odoo, jadi terlihat semua staf.

| Hak (grup Odoo) | Bisa |
|---|---|
| Show Accounting Features - Readonly | Melihat semua layar |
| Show Full Accounting Features (Bookkeeper) | + tandai lapor SPT, tulis catatan |
| Accounting Administrator | + koreksi fiskal, tutup buku, ubah/hapus catatan orang lain |
| HR Administrator | + PPh 21 per karyawan & NIK |

## Menjalankan

Odoo harus berjalan (`docker compose up -d` di `../layes-tax`) dengan modul `l10n_id_layes_consultant` terpasang
(versi 20.0.1.3.0: upgrade modul setelah menarik perubahan, lalu restart Odoo; image Odoo dibangun dari `../layes-tax/Dockerfile` dengan `docker compose up -d --build`).

```bash
cd frontend
cp .env.example .env      # VITE_ODOO_DB = nama database Odoo
npm install
npm run dev               # http://localhost:5173, login dengan akun Odoo
```

Dev server meneruskan `/web`, `/layes` dan `/odoo` ke Odoo (`ODOO_URL`, default `http://localhost:8069`) supaya cookie session
Odoo terkirim dan tautan "buka di Odoo" memakai login yang sama. Untuk produksi: `npm run build`, sajikan `dist/` dan
teruskan `/web`, `/layes`, `/odoo` (dan `/websocket` bila web client Odoo dipakai lewat domain ini) ke Odoo dari
**domain yang sama** (nginx/Caddy).

Klien yang muncul = *Allowed Companies* user di Odoo.

## Struktur

```
src/lib/api.ts              koneksi & tipe endpoint Odoo
src/lib/session.tsx         login gate, masa pajak aktif
src/lib/notifications.ts    aturan notifikasi dashboard (setor, lapor, draft)
src/components/             Shell, ui (badge setor/lapor, kartu, overlay), table (Th, YearPicker), tabel laporan, grafik,
                            buku besar, FilingDialog (lapor SPT + isi dari bukti), ReminderDialog (draf pengingat AI),
                            LockDateDialog (tutup buku), ClientNotes
src/pages/                  Login, Dashboard, client/* (tab per klien)
```

Desain: [DESIGN.md](DESIGN.md).

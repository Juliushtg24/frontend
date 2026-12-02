# Design system: Layes Konsultan (aplikasi)

Turunan dari situs landing `website-layes-consultant` (`src/app/globals.css`) dan logo Layes: navy + teal, Montserrat untuk
judul, Plus Jakarta Sans untuk teks. Semua token ada di [src/index.css](src/index.css); komponen memakai token, bukan hex.

## Token

| Kelompok | Token | Nilai (terang) | Pakai untuk |
|---|---|---|---|
| Brand | `navy` / `navy-2` | `#0d3061` / `#08224a` | Sidebar, tombol sekunder kuat (Excel) |
| | `accent` / `accent-hover` | `#14c4bf` / `#0fb0ab` | Tombol utama, tab aktif, titik "belum dibaca" |
| | `accent-soft` / `accent-ink` | `#e2f6f5` / `#00626b` | Baris masa terpilih, pill draft/otomatis, tautan teks |
| Permukaan | `bg`, `surface`, `card`, `line`, `tint` | `#f3f7fa`, `#eaf0f6`, `#fff`, `#d8e0ea`, `#e6eef8` | Latar, kontrol tersegmen, kartu, garis, kolom total |
| Teks | `ink`, `muted` | `#0f213b`, `#4a5a70` | Semua teks dan angka (angka tidak pernah berwarna seri) |
| Status | `--ok-*`, `--soon-*`, `--late-*`, `--open-*`, `--none-*` | bg / ink / dot | Hanya status kewajiban pajak |
| Grafik | `--series-1`, `--series-2` | `#0e9f9a`, `#2563b8` | Pendapatan, biaya (lolos validator dataviz; gelap `#20b3ad`, `#4f92ea`) |
| Bentuk | `radius-card` 14px, `radius-panel` 20px, `radius-field` 10px; tombol pil penuh | | |
| Tipe | `text-2xs` 12px … `text-2xl` 32px; judul `font-display` 800, tracking −0.015em; angka `.num` tabular | | |

Mode gelap mengikuti `prefers-color-scheme`, dengan nilai gelap yang dipilih sendiri (bukan dibalik otomatis).

## Status kewajiban pajak

Status selalu **ikon + label**, tidak pernah warna saja. Urutan (terburuk dulu) dipakai untuk mengurutkan klien dan titik di sidebar.

| Status | Ikon | Arti |
|---|---|---|
| Terlambat | segitiga | Lewat tenggat setor, atau ada tunggakan masa sebelumnya |
| Segera | jam | Tenggat ≤ 7 hari |
| Belum setor | lingkaran | Masih ada sisa, tenggat belum dekat |
| Lunas | centang | Sudah disetor / dikompensasi |
| Nihil | garis | Tidak ada pajak terutang |

**Status lapor SPT Masa** (`ReportBadge`) terpisah dari status setor dan selalu tampil *bergaris tepi* (badge setor berisi),
jadi keduanya bisa berdampingan di satu sel tanpa tertukar: Sudah lapor (dokumen + centang, hijau), Lapor segera (jam),
Terlambat lapor (segitiga), Belum lapor (dokumen, abu-abu). Di dashboard hanya tampil bila bukan "Belum lapor".

## Komponen

| Komponen | File | Catatan |
|---|---|---|
| `StatusBadge` (md/sm), `StatusDot` | `components/ui.tsx` | sm memakai label pendek ("Belum") untuk tabel padat |
| `Pill` (tint / accent / line) | | PKP, Non-PKP, n draft, otomatis |
| `Card` (judul + aksi + `toolbar`) | | Header: judul/subjudul kiri, aksi (ekspor, tambah) kanan. `toolbar`: baris parameter (tanggal, tahun, status entri, filter) di bawah header |
| `Figures` | | Deretan angka ringkas dalam satu permukaan, dipisah garis tipis; `inset` di dalam kartu, `heading` = kolom judul kiri, `tone` = ikon + warna label, `to` = tautan ke rincian. Menggantikan kartu `Stat` |
| `Segmented` | | Pilihan laporan/rekap/filter; `aria-pressed` |
| `Loading`, `ErrorState`, `Empty` | | Kerangka berdenyut; error 403 → "Akses ditolak" |
| `Overlay` modal / drawer | | Escape & klik latar menutup, fokus masuk panel |
| `ReportTable` | `components/ReportTable.tsx` | Gaya baris header/category/detail/total/ratio dari wizard Odoo, kolom pertama lengket, kolom total diberi `tint` |
| `LedgerDrawer` | `components/LedgerDrawer.tsx` | Drill-down buku besar dari laporan & neraca saldo |
| `TrendChart` | `components/TrendChart.tsx` | Batang berpasangan, satu sumbu, legenda + total, tooltip per bulan, tampilan tabel |
| `NotificationBell`, `NoticeList` | `components/Notifications.tsx` | Severity: terlambat / segera / info |
| `ReportBadge` | `components/ui.tsx` | Status lapor SPT, badge bergaris tepi (lihat di atas) |
| `Th`, `YearPicker` | `components/table.tsx` | Kepala tabel angka (rata kanan) dan pilihan tahun pajak |
| `FilingDialog` | `components/FilingDialog.tsx` | Tandai / ubah / batalkan lapor SPT + unggah bukti (di atas form); baca saja tanpa hak edit. "Isi dari bukti" (AI): kolom yang diisi berlatar `accent-soft` + pill "diisi AI" sampai staf mengubahnya; peringatan server di kotak `--soon` |
| `ReminderDialog` | `components/ReminderDialog.tsx` | Draf pengingat AI: saluran (Segmented), instruksi, "Data dari Odoo yang dipakai" di atas draf yang bisa diedit, Salin / Buka WhatsApp / Buka email |
| `LockDateDialog` | `components/LockDateDialog.tsx` | Tutup buku: dua tanggal kunci, saran "Akhir masa", konfirmasi saat membuka kunci |
| `ClientNotes` | `components/ClientNotes.tsx` | Catatan tim; disematkan diberi latar `accent-soft`, aksi muncul saat hover/fokus |
| `DeadlineTimeline` | `components/DeadlineTimeline.tsx` | Garis tenggat masa (lihat di bawah); data dari `lib/deadlines.ts` |

## Garis tenggat (elemen utama dashboard & ringkasan)

Satu-satunya elemen yang "berani"; sekelilingnya sengaja tenang. Rel kalender bulan pengerjaan (masa November →
rel Desember), bagian yang sudah lewat terisi navy (teal di mode gelap) sampai penanda **Hari ini** (teal). Tiap
tanggal tenggat: angka hari Montserrat 800 32px, titik di rel (cincin navy = tertunda, merah = lewat, hijau + centang
= selesai), judul ("Setor PPh", "Lapor PPh", "Setor & lapor PPN") dan apa yang tertunda. Kotak kiri: yang sudah lewat
tenggat (merah) atau garis putus "Tidak ada" bila aman.

- Dashboard: hitungan klien; klik tanggal atau "Lewat tenggat" menyaring tabel, kolom pajak lain diredupkan, chip
  "Tenggat terpilih" dengan tombol hapus menggantikan filter kelompok.
- Ringkasan klien: nama pajak yang tertunda, tidak bisa diklik.
- Label diletakkan tepat di tanggalnya; bila dua tenggat lebih rapat dari 150px (layar sempit), titik tetap di rel
  dan label pindah ke baris rata di bawahnya.
- Satu-satunya gerak otomatis: rel terisi sampai hari ini saat dimuat (`.timeline-elapsed`). Kartu tidak lagi
  memakai `rv` di dashboard & ringkasan.

## Konvensi tab klien

- Tanpa animasi masuk (`rv`) di halaman; gerak hanya untuk respons aksi (dialog, drawer, toast) dan garis tenggat.
- Angka ringkas memakai `Figures`, selalu dengan "Rp"; nilai lengkap di sub-teks bila nilai utama diringkas (`Rp 222 jt`).
- Ekspor selalu `btn-line btn-sm` + ikon unduh, label menyebut isi bila bukan laporan itu sendiri ("Lampiran penyusutan (Excel)").
- Status entri: "Hanya terposting" / "Termasuk draft". Meta disambung koma atau kalimat, bukan titik tengah; tanpa "→".
- Baris total tabel: semibold dengan garis atas 2px; angka sel normal, kolom kunci (total/selisih) semibold.

## Asisten AI

- Ikon `IconSpark` menandai aksi yang memanggil AI; tombolnya `btn-line btn-sm` (draf pengingat, isi dari bukti), tidak pernah tombol utama form.
- Selalu mengusulkan, tidak pernah menyimpan/mengirim sendiri. Hasil AI ditandai ("diisi AI", "draf AI, periksa sebelum kirim").
- Sebelum memanggil, satu baris `text-2xs muted` menyebut apa yang dikirim ke penyedia AI (`me.ai_provider`).
- Angka di hasil AI dicek server terhadap data Odoo; selisih tampil sebagai peringatan `--soon`, bukan disembunyikan.
- Tanpa `me.ai` (server tanpa kunci API) semua tombol AI disembunyikan, bukan dinonaktifkan.
- Setelah permintaan berhasil, dialog menyebut sisa kuota harian (`sisaKuota`) dan menautkan Riwayat AI. Halaman Riwayat AI (`pages/AiHistory.tsx`): `Figures` pemakaian/batas/penyedia, tabel + drawer rincian (draf asli sebelum diedit), status sebagai teks + ikon (Berhasil / Gagal / Ditolak batas harian).

## Penekanan

Tebal hanya bila membawa informasi: H1, angka tanggal tenggat, angka kunci di kalimat ringkasan, judul pemberitahuan
yang belum dibaca, nama baris (pajak). Header tabel memakai sentence case, berat normal, warna `muted` (`Th`).
Judul kartu 700, bukan 800. Tombol filter tidak aktif berat normal, yang aktif semibold. Ringkasan dashboard berupa
satu kalimat, bukan kartu statistik; posisi kas/piutang/hutang satu strip bertanggal ("per 2 Des 2026").

## Pola

- **Masa pajak global** di topbar (‹ November 2026 ›, default bulan lalu); semua layar mengikuti masa ini.
- **Klien di sidebar** dengan titik status terburuk: pindah klien satu klik dari mana saja.
- Angka Rupiah tanpa "Rp" di tabel, negatif dalam kurung, `–` untuk nol; ringkas (`Rp 5,1 M`) hanya di kartu statistik.
- Target layar laptop 1366–1536px; tabel lebar digeser horizontal dengan kolom keterangan tetap. Tabel baru dicek muat di
  1366px tanpa geser: kolom turunan (neto, metode) dipindah ke sub-teks atau ke ekspor Excel.
- Baris yang bisa dibuka (karyawan, mitra di umur piutang) memakai chevron + `aria-expanded`; rincian di latar `surface`.
- Tulis ke Odoo hanya untuk data kerja konsultan (lapor SPT, catatan, koreksi fiskal, kunci). Dokumen akuntansi tetap
  diposting di Odoo lewat tautan "Odoo ↗".

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const rupiahFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

/** 1.234.567 — negatif dalam kurung, seperti laporan akuntansi. */
export function rp(value: number | null | undefined, { zero = "–" } = {}) {
  if (value === null || value === undefined) return "";
  const v = Math.round(value);
  if (v === 0) return zero;
  return v < 0 ? `(${rupiahFmt.format(-v)})` : rupiahFmt.format(v);
}

/** Rp 1,2 M / Rp 350 jt — untuk kartu ringkas. */
export function rpShort(value: number) {
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  const f = (n: number, unit: string) =>
    `${sign}Rp ${n.toLocaleString("id-ID", { maximumFractionDigits: n < 10 ? 1 : 0 })} ${unit}`;
  if (abs >= 1e12) return f(abs / 1e12, "T");
  if (abs >= 1e9) return f(abs / 1e9, "M");
  if (abs >= 1e6) return f(abs / 1e6, "jt");
  if (abs >= 1e3) return f(abs / 1e3, "rb");
  return `${sign}Rp ${Math.round(abs)}`;
}

/**
 * Jumlah Rupiah bulat dari ketikan pengguna: "1500000", "1.500.000", "Rp 1.500.000".
 * null bila ada desimal atau pemisah yang ambigu ("1.500.000,50", "1,500,000") supaya tidak salah 100×.
 */
export function parseRupiah(text: string): number | null {
  const s = text.replace(/^\s*rp\.?/i, "").replace(/\s/g, "");
  if (/^\d+$/.test(s)) return Number(s);
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ""));
  return null;
}

export function ratio(value: number) {
  return value.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function parseDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** 15 Des 2026 */
export function tgl(iso: string | false | null | undefined) {
  if (!iso) return "–";
  const d = parseDate(iso);
  return `${d.getDate()} ${BLN[d.getMonth()]} ${d.getFullYear()}`;
}

/** "2026-11" -> "November 2026" */
export function masa(period: string) {
  const [y, m] = period.split("-").map(Number);
  return `${BULAN[m - 1]} ${y}`;
}

export function shiftPeriod(period: string, months: number) {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(y, m - 1 + months, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function isoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** NPWP 15 digit -> 09.154.328.7-601.200; 16 digit (NIK/NPWP baru) dikelompokkan 4-4-4-4. */
export function npwp(vat: string) {
  const d = vat.replace(/\D/g, "");
  if (d.length === 15) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}.${d.slice(8, 9)}-${d.slice(9, 12)}.${d.slice(12)}`;
  if (d.length === 16) return d.replace(/(\d{4})(?=\d)/g, "$1 ");
  return vat || "NPWP belum diisi";
}

/** "Sisa 27 permintaan AI hari ini." (kosong bila tanpa batas). */
export function sisaKuota(usage: { used: number; limit: number }) {
  return usage.limit ? `Sisa ${Math.max(0, usage.limit - usage.used)} permintaan AI hari ini.` : "";
}

export function relDays(days: number) {
  if (days === 0) return "hari ini";
  if (days === 1) return "besok";
  if (days > 0) return `${days} hari lagi`;
  return `lewat ${-days} hari`;
}

/** Waktu dari Odoo (UTC "YYYY-MM-DD HH:MM:SS") di zona browser: "2 Des 2026 11.05". */
export function waktu(utc: string) {
  const d = new Date(`${utc.replace(" ", "T")}Z`);
  const jam = `${String(d.getHours()).padStart(2, "0")}.${String(d.getMinutes()).padStart(2, "0")}`;
  return `${d.getDate()} ${BLN[d.getMonth()]} ${d.getFullYear()} ${jam}`;
}

/** Bilangan bulat dengan pemisah ribuan (jumlah token, permintaan): 12.345. */
export function ribuan(n: number) {
  return n.toLocaleString("id-ID");
}

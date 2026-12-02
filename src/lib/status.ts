import type { ClientCard, ObligationStatus, ReportStatus } from "./api";

/** Status lapor SPT Masa; nada sama dengan status setor (dilapor = hijau). */
export const REPORT_STATUS: Record<ReportStatus, { label: string; short: string; tone: string; hint: string }> = {
  dilapor: { label: "Sudah lapor", short: "Dilapor", tone: "ok", hint: "SPT Masa sudah ditandai dilapor" },
  terlambat: { label: "Terlambat lapor", short: "Telat lapor", tone: "late", hint: "Lewat tenggat lapor SPT Masa" },
  segera: { label: "Lapor segera", short: "Lapor segera", tone: "soon", hint: "Tenggat lapor 7 hari lagi atau kurang" },
  belum: { label: "Belum lapor", short: "Belum lapor", tone: "none", hint: "Belum ditandai dilapor; tenggat belum dekat" },
  luar: { label: "Tidak dipantau", short: "Tak dipantau", tone: "none", hint: "Masa sebelum lapor SPT dicatat di aplikasi ini" },
};

/** Status lapor yang masih perlu dikerjakan (bukan sudah lapor, bukan di luar masa pantau). */
export const reportOpen = (s: ReportStatus) => s !== "dilapor" && s !== "luar";

export const STATUS: Record<ObligationStatus, { label: string; short: string; tone: string; rank: number; hint: string }> = {
  terlambat: { label: "Terlambat", short: "Terlambat", tone: "late", rank: 0, hint: "Lewat tenggat setor atau ada tunggakan masa sebelumnya" },
  segera: { label: "Segera", short: "Segera", tone: "soon", rank: 1, hint: "Tenggat setor 7 hari lagi atau kurang" },
  belum: { label: "Belum setor", short: "Belum", tone: "open", rank: 2, hint: "Masih ada sisa hutang pajak, tenggat belum dekat" },
  lunas: { label: "Lunas", short: "Lunas", tone: "ok", rank: 3, hint: "Sudah disetor / dikompensasi" },
  nihil: { label: "Nihil", short: "Nihil", tone: "none", rank: 4, hint: "Tidak ada pajak terutang di masa ini" },
};

/** Status terburuk klien: dipakai untuk urutan dan titik status di sidebar. */
export function worstStatus(client: ClientCard): ObligationStatus {
  return client.obligations.reduce<ObligationStatus>(
    (worst, o) => (STATUS[o.status].rank < STATUS[worst].rank ? o.status : worst),
    "nihil",
  );
}

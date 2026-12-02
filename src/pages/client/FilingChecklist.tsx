import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FilingDialog } from "../../components/FilingDialog";
import { IconInfo, IconPaperclip } from "../../components/icons";
import { Th } from "../../components/table";
import { useToast } from "../../components/Toast";
import { ErrorState, Figures, Loading, ReportBadge, StatusBadge } from "../../components/ui";
import { api, ApiError, type Obligation } from "../../lib/api";
import { isoDate, masa, tgl } from "../../lib/format";
import { useMe } from "../../lib/session";
import { REPORT_STATUS, STATUS } from "../../lib/status";

const CODES = [
  { code: "ppn", label: "PPN" },
  { code: "pph21", label: "PPh 21" },
  { code: "pph23", label: "PPh 23" },
  { code: "pph4_2", label: "PPh 4(2)" },
] as const;

/** Checklist setahun: per masa, status setor (buku besar) dan lapor SPT Masa. Klik sel untuk menandai lapor. */
export function FilingChecklist({ clientId, year, highlight, pkp, since }: {
  clientId: number;
  year: number;
  highlight: string;
  pkp: boolean;
  since: string | false;
}) {
  const q = useQuery({ queryKey: ["filings", clientId, year], queryFn: () => api.filings(clientId, year) });
  const [open, setOpen] = useState<{ period: string; obligation: Obligation } | null>(null);
  if (q.error) return <div className="p-5"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>;
  if (q.isPending) return <Loading rows={8} />;

  const codes = CODES.filter((c) => pkp || c.code !== "ppn");
  const ended = q.data.months.filter((m) => m.ended).flatMap((m) => m.obligations).filter((o) => o.report_status !== "luar");
  const filed = ended.filter((o) => o.report_status === "dilapor").length;
  const late = ended.filter((o) => o.report_status === "terlambat").length;
  const soon = ended.filter((o) => o.report_status === "segera").length;

  return (
    <>
      <Tracking clientId={clientId} since={since} late={late} />
      <Figures
        inset
        label={`Ringkasan lapor SPT ${year}`}
        items={[
          { label: "SPT dilapor", value: `${filed} / ${ended.length}`, sub: since ? `masa yang sudah berakhir sejak ${masa(since.slice(0, 7))}` : "masa yang sudah berakhir" },
          { label: "Terlambat lapor", value: late, sub: "lewat tenggat, belum ditandai", tone: late ? "late" : undefined },
          { label: "Tenggat 7 hari lagi atau kurang", value: soon, sub: "segera dilapor", tone: soon ? "soon" : undefined },
        ]}
      />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line">
              <Th left>Masa</Th>
              {codes.map((c) => <Th key={c.code} left>{c.label}</Th>)}
            </tr>
          </thead>
          <tbody>
            {q.data.months.map((m) => {
              const untracked = m.obligations.length > 0 && m.obligations.every((o) => o.report_status === "luar");
              return (
                <tr key={m.month} className={`border-b border-line align-top last:border-0 ${m.month === highlight ? "bg-accent-soft" : ""}`}>
                  <td className="py-2.5 pr-3 pl-5 font-semibold whitespace-nowrap">
                    {m.label}
                    {!m.ended && m.obligations.length > 0 && <span className="block text-2xs font-normal text-muted">masa berjalan</span>}
                    {untracked && <span className="block text-2xs font-normal text-muted">lapor tidak dipantau</span>}
                  </td>
                  {codes.map((c) => {
                    const o = m.obligations.find((x) => x.code === c.code);
                    if (!o) return <td key={c.code} className="px-3 py-2.5 text-muted last:pr-5">–</td>;
                    const showReport = m.ended && o.report_status !== "luar";
                    return (
                      <td key={c.code} className="px-1.5 py-1.5 last:pr-4">
                        <button
                          type="button"
                          onClick={() => setOpen({ period: m.month, obligation: o })}
                          aria-label={`${o.label} masa ${m.label}: setor ${STATUS[o.status].label.toLowerCase()}, lapor ${REPORT_STATUS[o.report_status].label.toLowerCase()}`}
                          className="w-full cursor-pointer rounded-field px-1.5 py-1 text-left transition-colors hover:bg-surface"
                        >
                          <span className="flex flex-wrap items-center gap-1">
                            <StatusBadge status={o.status} size="sm" />
                            {showReport && <ReportBadge status={o.report_status} size="sm" />}
                          </span>
                          {o.filing ? (
                            <span className="num mt-0.5 flex items-center gap-1 text-2xs text-muted">
                              {tgl(o.filing.report_date)}
                              {o.filing.attachment && <IconPaperclip width={11} height={11} aria-label="ada bukti lapor" />}
                            </span>
                          ) : showReport && o.report_status !== "belum" ? (
                            <span className="num mt-0.5 block text-2xs text-muted">tenggat {tgl(o.report_deadline)}</span>
                          ) : null}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-5 py-3 text-2xs text-muted">
        Badge berisi = status setor dari buku besar. Badge bergaris = status lapor SPT Masa yang ditandai staf (tanggal lapor, BPE, NTPN, bukti).
        Klik sel untuk menandai atau melihat bukti lapor.
      </p>
      {open && <FilingDialog clientId={clientId} period={open.period} obligation={open.obligation} onClose={() => setOpen(null)} />}
    </>
  );
}

/**
 * Sejak masa mana lapor SPT klien dicatat di aplikasi. Masa sebelumnya tidak dihitung terlambat lapor; tanpa ini
 * klien yang baru dipindahkan ke aplikasi menampilkan puluhan "Telat lapor" untuk masa yang sebenarnya sudah dilapor.
 */
function Tracking({ clientId, since, late }: { clientId: number; since: string | false; late: number }) {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(since ? since.slice(0, 7) : "");
  const save = useMutation({
    mutationFn: (next: string | null) => api.setFilingSince(clientId, next),
    onSuccess: (_, next) => {
      qc.invalidateQueries({ queryKey: ["filings", clientId] });
      qc.invalidateQueries({ queryKey: ["client", clientId] });
      qc.invalidateQueries({ queryKey: ["clients"] });
      setEditing(false);
      toast(next ? `Lapor SPT dipantau sejak ${masa(next)}.` : "Semua masa kembali dipantau.");
    },
  });
  const canManage = me.rights.manage;
  const thisMonth = isoDate(new Date()).slice(0, 7);
  // Banyak terlambat tanpa masa pantau: hampir pasti riwayat sebelum aplikasi dipakai.
  const suggest = !since && late >= 4;

  if (editing) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value) save.mutate(value);
        }}
        className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-5 py-3 text-sm"
      >
        <label htmlFor="filing-since" className="font-semibold">Lapor SPT dicatat di aplikasi sejak masa</label>
        <input id="filing-since" type="month" required max={thisMonth} value={value} onChange={(e) => setValue(e.target.value)} className="field num min-h-8 w-44 py-1 text-xs" />
        <button type="submit" disabled={save.isPending} className="btn btn-primary btn-sm">{save.isPending ? "Menyimpan…" : "Simpan"}</button>
        <button type="button" onClick={() => setEditing(false)} className="btn btn-line btn-sm">Batal</button>
        {since && (
          <button type="button" onClick={() => save.mutate(null)} disabled={save.isPending} className="cursor-pointer text-xs font-semibold text-muted hover:text-ink">
            Pantau semua masa
          </button>
        )}
        <p className="w-full text-xs text-muted">Masa sebelumnya ditampilkan "Tidak dipantau" dan tidak dihitung terlambat lapor. Data lapor yang sudah dicatat tidak berubah.</p>
        {save.error && <p role="alert" className="w-full text-xs font-semibold text-[var(--late-ink)]">{save.error instanceof ApiError ? save.error.message : "Gagal menyimpan."}</p>}
      </form>
    );
  }
  if (since) {
    return (
      <p className="border-b border-line px-5 py-2.5 text-xs text-muted">
        Lapor SPT dicatat sejak <b className="font-semibold text-ink">{masa(since.slice(0, 7))}</b>; masa sebelumnya tidak dipantau.
        {canManage && <button type="button" onClick={() => setEditing(true)} className="ml-2 cursor-pointer rounded-md py-1 font-semibold text-accent-ink hover:underline">Ubah</button>}
      </p>
    );
  }
  if (!suggest) return null;
  return (
    <div className="flex items-start gap-3 border-b border-line bg-[var(--soon-bg)] px-5 py-3 text-xs text-[var(--soon-ink)]">
      <IconInfo width={16} height={16} className="mt-px flex-none" />
      <p className="flex-1">
        {late} SPT tercatat terlambat lapor. Bila lapor masa-masa itu dilakukan sebelum klien ini dikelola di aplikasi,
        atur sejak masa mana lapor SPT dicatat di sini supaya masa sebelumnya tidak dihitung terlambat.
        {!canManage && " Pengaturan ini butuh grup Accounting Administrator di Odoo."}
      </p>
      {canManage && (
        <button type="button" onClick={() => setEditing(true)} className="btn btn-line btn-sm flex-none">Atur masa mulai</button>
      )}
    </div>
  );
}

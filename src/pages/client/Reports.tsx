import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { IconDownload } from "../../components/icons";
import { LedgerDrawer, type LedgerTarget } from "../../components/LedgerDrawer";
import { OffPeriodNote } from "../../components/PeriodNote";
import { ReportTable } from "../../components/ReportTable";
import { Card, ErrorState, Loading, Segmented } from "../../components/ui";
import { api, type ReportType } from "../../lib/api";
import { isoDate, tgl } from "../../lib/format";
import { usePeriod } from "../../lib/session";
import { useClientContext } from "./ClientLayout";

export const REPORTS: { value: ReportType; label: string }[] = [
  { value: "neraca", label: "Neraca" },
  { value: "laba_rugi", label: "Laba rugi" },
  { value: "modal", label: "Perubahan modal" },
  { value: "arus_kas", label: "Arus kas" },
  { value: "rasio", label: "Rasio" },
  { value: "pph_final", label: "PPh Final UMKM" },
  { value: "fiskal", label: "Koreksi fiskal & PPh Badan" },
];

/** Akhir masa aktif: tanggal laporan bawaan. */
export function periodEnd(period: string) {
  const [y, m] = period.split("-").map(Number);
  return isoDate(new Date(y, m, 0));
}

export function Reports() {
  const { clientId } = useClientContext();
  const [period] = usePeriod();
  const [params, setParams] = useSearchParams();
  const type = (params.get("jenis") as ReportType) || "neraca";
  const dateTo = params.get("per") || periodEnd(period);
  const targetMove = params.get("status") || "posted";
  const set = (k: string, v: string) => setParams((p) => { p.set(k, v); return p; }, { replace: true });
  const [ledger, setLedger] = useState<LedgerTarget | null>(null);

  const q = useQuery({
    queryKey: ["report", clientId, type, dateTo, targetMove],
    queryFn: () => api.report(clientId, type, dateTo, targetMove),
  });
  const exportUrl = (format: "pdf" | "xlsx") => api.reportExportUrl(clientId, type, format, dateTo, targetMove);

  return (
    <div className="space-y-4">
      {params.has("per") && dateTo !== periodEnd(period) && (
        <OffPeriodNote what={`posisi per ${tgl(dateTo)}`} onReset={() => setParams((p) => { p.delete("per"); return p; }, { replace: true })} />
      )}
      <Segmented<ReportType> label="Jenis laporan" value={type} onChange={(v) => set("jenis", v)} options={REPORTS} />
      <Card
        pad={false}
        title={
          <div>
            <h2 className="text-base font-bold">{REPORTS.find((r) => r.value === type)?.label}</h2>
            <p className="text-xs text-muted">Posisi {tgl(dateTo)}, {targetMove === "posted" ? "hanya entri terposting" : "termasuk entri draft"}</p>
          </div>
        }
        action={
          <div className="flex items-center gap-2">
            <a href={exportUrl("pdf")} className="btn btn-line btn-sm" download><IconDownload /> PDF</a>
            <a href={exportUrl("xlsx")} className="btn btn-line btn-sm" download><IconDownload /> Excel</a>
          </div>
        }
        toolbar={
          <>
            <label className="flex items-center gap-2 text-xs text-muted">
              Posisi per tanggal
              <input type="date" value={dateTo} onChange={(e) => e.target.value && set("per", e.target.value)} className="field num min-h-8 w-40 py-1 text-xs" />
            </label>
            <Segmented label="Status entri" value={targetMove} onChange={(v) => set("status", v)} options={[{ value: "posted", label: "Hanya terposting" }, { value: "all", label: "Termasuk draft" }]} />
          </>
        }
      >
        {q.error ? (
          <div className="p-5"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
        ) : q.isPending ? (
          <Loading rows={10} />
        ) : (
          <>
            <ReportTable
              report={q.data}
              onAccount={(accountId, label) =>
                setLedger({
                  accountId,
                  label,
                  dateFrom: `${dateTo.slice(0, 4)}-01-01`, // saldo sebelum tanggal ini jadi baris "Saldo awal"
                  dateTo,
                })
              }
            />
            <p className="border-t border-line px-5 py-3 text-2xs text-muted">
              Klik nama akun untuk membuka buku besarnya. Angka dalam kurung = negatif. Kolom bulanan Januari s.d. bulan tanggal laporan, total tahun berjalan, dan tahun lalu.
            </p>
          </>
        )}
      </Card>
      <LedgerDrawer clientId={clientId} target={ledger} targetMove={targetMove} onClose={() => setLedger(null)} />
    </div>
  );
}

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { useSearchParams } from "react-router";
import { IconChevronDown, IconDownload } from "../../components/icons";
import { OffPeriodNote } from "../../components/PeriodNote";
import { Th } from "../../components/table";
import { Card, Empty, ErrorState, Figures, Loading, Segmented } from "../../components/ui";
import { api, type AgingKind, type AgingPartner } from "../../lib/api";
import { isoDate, rp, rpShort, tgl } from "../../lib/format";
import { usePeriod } from "../../lib/session";
import { useClientContext } from "./ClientLayout";
import { periodEnd } from "./Reports";

/** Umur piutang & hutang per mitra, per tanggal; klik mitra untuk melihat dokumen yang belum lunas. */
export function Aging() {
  const { clientId } = useClientContext();
  const [params, setParams] = useSearchParams();
  const kind = (params.get("jenis") === "hutang" ? "payable" : "receivable") as AgingKind;
  const [period] = usePeriod();
  const today = isoDate(new Date());
  // Ikut masa aktif: posisi per akhir masa (cocok dengan neraca saldo masa itu), atau hari ini bila masa berjalan.
  const defaultDate = periodEnd(period) < today ? periodEnd(period) : today;
  const date = params.get("per") || defaultDate;
  const set = (k: string, v: string) => setParams((p) => { p.set(k, v); return p; }, { replace: true });
  const [open, setOpen] = useState<number | null>(null);
  const q = useQuery({ queryKey: ["aging", clientId, kind, date], queryFn: () => api.aging(clientId, kind, date), placeholderData: keepPreviousData });
  const noun = kind === "receivable" ? "piutang" : "hutang";

  const overdue = q.data ? q.data.total - q.data.totals.current : 0;
  const over90 = q.data?.totals.d90plus ?? 0;

  return (
    <div className="space-y-4">
      {params.has("per") && date !== defaultDate && (
        <OffPeriodNote what={`umur per ${tgl(date)}`} onReset={() => setParams((p) => { p.delete("per"); return p; }, { replace: true })} />
      )}
      <Card
        pad={false}
        title={
          <Segmented<AgingKind>
            label="Jenis umur"
            value={kind}
            onChange={(v) => set("jenis", v === "payable" ? "hutang" : "piutang")}
            options={[
              { value: "receivable", label: "Umur piutang" },
              { value: "payable", label: "Umur hutang" },
            ]}
          />
        }
        action={<a href={api.agingExportUrl(clientId, kind, date)} className="btn btn-line btn-sm"><IconDownload /> Excel</a>}
        toolbar={
          <label className="flex items-center gap-2 text-xs text-muted">
            Posisi per tanggal
            <input type="date" value={date} max={today} onChange={(e) => e.target.value && set("per", e.target.value)} className="field num min-h-8 w-40 py-1 text-xs" />
          </label>
        }
      >
        {q.data && (
          <Figures
            inset
            label={`Ringkasan umur ${noun}`}
            items={[
              { label: `Total ${noun}`, value: rpShort(q.data.total), sub: `${q.data.partners.length} ${kind === "receivable" ? "pelanggan" : "pemasok"}, per ${tgl(q.data.date)}` },
              { label: "Belum jatuh tempo", value: rpShort(q.data.totals.current), sub: `Rp ${rp(q.data.totals.current, { zero: "0" })}` },
              { label: "Lewat jatuh tempo", value: rpShort(overdue), sub: q.data.total ? `${Math.round((overdue / q.data.total) * 100)}% dari total` : "Tidak ada", tone: overdue > 0 ? "soon" : undefined },
              { label: "Lewat lebih dari 90 hari", value: rpShort(over90), sub: kind === "receivable" ? "kandidat penyisihan atau penagihan khusus" : "perlu konfirmasi ke pemasok", tone: over90 > 0 ? "late" : undefined },
            ]}
          />
        )}
        {q.error ? (
          <div className="p-5"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
        ) : q.isPending ? (
          <Loading rows={6} />
        ) : q.data.partners.length ? (
          <div className={`overflow-x-auto transition-opacity ${q.isPlaceholderData ? "opacity-60" : ""}`}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line">
                  <Th left>{kind === "receivable" ? "Pelanggan" : "Pemasok"}</Th>
                  {q.data.buckets.map((b) => <Th key={b.key}>{b.label}</Th>)}
                  <Th>Total</Th>
                </tr>
              </thead>
              <tbody className="num">
                {q.data.partners.map((p, i) => (
                  <Fragment key={p.partner?.id ?? `none-${i}`}>
                    <tr className="border-b border-line text-right">
                      <td className="py-2.5 pr-3 pl-5 text-left">
                        <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} className="flex cursor-pointer items-start gap-1.5 text-left font-semibold hover:underline">
                          <IconChevronDown width={16} height={16} className={`mt-0.5 flex-none transition-transform ${open === i ? "" : "-rotate-90"}`} />
                          <span>
                            {p.partner?.name ?? "Tanpa mitra"}
                            <span className="block text-2xs font-normal text-muted">{p.lines.length} dokumen{p.partner?.vat ? `, NPWP ${p.partner.vat}` : ""}</span>
                          </span>
                        </button>
                      </td>
                      {q.data.buckets.map((b) => <td key={b.key} className={`px-3 ${b.key === "current" ? "text-muted" : ""}`}>{rp(p.buckets[b.key])}</td>)}
                      <td className="py-2.5 pr-5 pl-3 font-semibold">{rp(p.total)}</td>
                    </tr>
                    {open === i && <Lines partner={p} buckets={q.data.buckets.map((b) => b.key)} />}
                  </Fragment>
                ))}
              </tbody>
              <tfoot className="num">
                <tr className="border-t-2 border-line text-right font-semibold">
                  <td className="py-3 pr-3 pl-5 text-left">Total</td>
                  {q.data.buckets.map((b) => <td key={b.key} className="px-3">{rp(q.data.totals[b.key])}</td>)}
                  <td className="pr-5 pl-3">{rp(q.data.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <Empty title={`Tidak ada ${noun} terbuka per ${tgl(date)}`}>Semua {kind === "receivable" ? "faktur penjualan" : "tagihan pembelian"} sudah lunas pada tanggal ini.</Empty>
        )}
        <p className="border-t border-line px-5 py-3 text-2xs text-muted">
          Umur dihitung dari tanggal jatuh tempo dokumen. Sisa = nilai dokumen dikurangi pelunasan yang tercatat sampai tanggal yang dipilih,
          jadi umur per tanggal lampau tetap cocok dengan neraca saldo tanggal itu.
        </p>
      </Card>
    </div>
  );
}

function Lines({ partner, buckets }: { partner: AgingPartner; buckets: string[] }) {
  return (
    <>
      {partner.lines.map((l) => (
        <tr key={l.id} className="border-b border-line bg-surface text-right text-xs">
          <td className="py-2 pr-3 pl-12 text-left">
            <span className="font-semibold">{l.move.name}</span>
            {l.ref && <span className="text-muted">, {l.ref}</span>}
            <span className="block text-2xs text-muted">
              {tgl(l.date)}, jatuh tempo {tgl(l.due_date)}{l.days_overdue > 0 && `, lewat ${l.days_overdue} hari`}
              {Math.abs(l.original - l.residual) >= 1 && `. Sisa dari ${rp(l.original)}`}
            </span>
          </td>
          {buckets.map((b) => <td key={b} className="px-3">{l.bucket === b ? rp(l.residual) : ""}</td>)}
          <td className="py-2 pr-5 pl-3 font-semibold">{rp(l.residual)}</td>
        </tr>
      ))}
    </>
  );
}

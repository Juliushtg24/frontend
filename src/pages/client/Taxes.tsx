import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { OffPeriodNote } from "../../components/PeriodNote";
import { Th, YearPicker } from "../../components/table";
import { Card, Empty, ErrorState, Figures, Loading, Segmented, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { rp, tgl } from "../../lib/format";
import { useMe, usePeriod } from "../../lib/session";
import { useClientContext } from "./ClientLayout";
import { FilingChecklist } from "./FilingChecklist";
import { PayrollTable } from "./PayrollTable";

type Tab = "lapor" | "ppn" | "pph21" | "karyawan" | "kredit";

export function Taxes() {
  const { clientId, client } = useClientContext();
  const me = useMe();
  const [period] = usePeriod();
  const [params, setParams] = useSearchParams();
  const requested = (params.get("tab") as Tab) || "lapor";
  const tab = requested === "karyawan" && !me.rights.payroll ? "lapor" : requested;
  const year = Number(params.get("tahun") || period.slice(0, 4));
  const set = (k: string, v: string) => setParams((p) => { p.set(k, v); return p; }, { replace: true });
  const highlight = params.get("masa") || period;
  const ownYear = params.has("tahun") && year !== Number(period.slice(0, 4));

  return (
    <div className="space-y-4">
    {ownYear && <OffPeriodNote what={`tahun ${year}`} onReset={() => setParams((p) => { p.delete("tahun"); return p; }, { replace: true })} />}
    <Card
      pad={false}
      title={
        <Segmented<Tab>
          label="Jenis rekap pajak"
          value={tab}
          onChange={(v) => set("tab", v)}
          options={[
            { value: "lapor", label: "Checklist lapor SPT" },
            { value: "ppn", label: "Rekap PPN" },
            { value: "pph21", label: "PPh 21" },
            ...(me.rights.payroll ? [{ value: "karyawan" as const, label: "PPh 21 per karyawan" }] : []),
            { value: "kredit", label: "Kredit pajak" },
          ]}
        />
      }
      action={<YearPicker year={year} onChange={(y) => set("tahun", String(y))} />}
    >
      {tab === "lapor" && <FilingChecklist clientId={clientId} year={year} highlight={highlight} pkp={client.pkp} since={client.filing_since} />}
      {tab === "karyawan" && <PayrollTable clientId={clientId} year={year} />}
      {tab === "ppn" && (client.pkp ? <PpnTable clientId={clientId} year={year} highlight={highlight} /> : (
        <Empty title="Klien bukan PKP">Klien tidak memungut PPN, jadi tidak ada rekap PPN. Ubah status PKP di pengaturan perusahaan Odoo bila sudah dikukuhkan.</Empty>
      ))}
      {tab === "pph21" && <Pph21Table clientId={clientId} year={year} highlight={highlight} />}
      {tab === "kredit" && <CreditTable clientId={clientId} year={year} />}
    </Card>
    </div>
  );
}

function PpnTable({ clientId, year, highlight }: { clientId: number; year: number; highlight: string }) {
  const q = useQuery({ queryKey: ["ppn", clientId, year], queryFn: () => api.ppn(clientId, year) });
  if (q.error) return <div className="p-5"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>;
  if (q.isPending) return <Loading rows={8} />;
  const months = q.data.months;
  const total = (k: "output" | "input" | "payable") => months.reduce((s, m) => s + m[k], 0);
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line">
              <Th left>Masa</Th><Th>PPN keluaran</Th><Th>PPN masukan</Th><Th>Lebih bayar masuk</Th>
              <Th>Kurang bayar (setor)</Th><Th>Lebih bayar dibawa</Th><Th>Tenggat</Th><Th left>Status</Th>
            </tr>
          </thead>
          <tbody className="num">
            {months.map((m) => (
              <tr key={m.month} className={`border-b border-line text-right ${m.month === highlight ? "bg-accent-soft" : ""}`}>
                <td className="py-2.5 pr-3 pl-5 text-left font-semibold">{m.label}</td>
                <td className="px-3">{rp(m.output)}</td>
                <td className="px-3">{rp(m.input)}</td>
                <td className="px-3 text-muted">{rp(m.carry_in)}</td>
                <td className="px-3 font-semibold">{rp(m.payable)}</td>
                <td className="px-3 text-muted">{rp(m.carry_out)}</td>
                <td className="px-3 text-xs">{tgl(m.pay_deadline)}</td>
                <td className="py-2.5 pr-5 pl-3 text-left">{m.status ? <StatusBadge status={m.status} size="sm" /> : <span className="text-xs text-muted">–</span>}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="num">
            <tr className="border-t-2 border-line text-right font-semibold">
              <td className="py-3 pr-3 pl-5 text-left">Total {year}</td>
              <td className="px-3">{rp(total("output"))}</td>
              <td className="px-3">{rp(total("input"))}</td>
              <td />
              <td className="px-3">{rp(total("payable"))}</td>
              <td colSpan={3} />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="border-t border-line px-5 py-3 text-2xs text-muted">
        Sama seperti sheet "Hutang PPN": masukan + lebih bayar bulan lalu dikompensasikan ke keluaran; sisanya disetor, kelebihannya dibawa ke bulan berikutnya. Status setor dari saldo Hutang PPN Keluaran (22103-00) dikurangi PPN Masukan yang belum dikompensasikan (13604-00).
      </p>
    </>
  );
}

function Pph21Table({ clientId, year, highlight }: { clientId: number; year: number; highlight: string }) {
  const q = useQuery({ queryKey: ["pph21", clientId, year], queryFn: () => api.pph21(clientId, year) });
  if (q.error) return <div className="p-5"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>;
  if (q.isPending) return <Loading rows={8} />;
  const { months, payroll_access } = q.data;
  const hasPayroll = payroll_access && months.some((m) => m.employees);
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line">
              <Th left>Masa</Th>
              <Th>PPh 21 di buku besar</Th>
              {hasPayroll && <><Th>Karyawan</Th><Th>Penghasilan bruto</Th><Th>Bruto PPh 21</Th><Th>PPh 21 slip gaji</Th></>}
            </tr>
          </thead>
          <tbody className="num">
            {months.map((m) => (
              <tr key={m.month} className={`border-b border-line text-right ${m.month === highlight ? "bg-accent-soft" : ""}`}>
                <td className="py-2.5 pr-3 pl-5 text-left font-semibold">{m.label}</td>
                <td className="px-3 font-semibold last:pr-5">{rp(m.ledger_pph21)}</td>
                {hasPayroll && (
                  <>
                    <td className="px-3">{m.employees ?? "–"}</td>
                    <td className="px-3">{rp(m.gross)}</td>
                    <td className="px-3">{rp(m.taxable_gross)}</td>
                    <td className="py-2.5 pr-5 pl-3">{rp(m.pph21)}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot className="num">
            <tr className="border-t-2 border-line text-right font-semibold">
              <td className="py-3 pr-3 pl-5 text-left">Total {year}</td>
              <td className="px-3 last:pr-5">{rp(months.reduce((s, m) => s + m.ledger_pph21, 0))}</td>
              {hasPayroll && <><td /><td className="px-3">{rp(months.reduce((s, m) => s + (m.gross ?? 0), 0))}</td><td /><td className="pr-5 pl-3">{rp(months.reduce((s, m) => s + (m.pph21 ?? 0), 0))}</td></>}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="border-t border-line px-5 py-3 text-2xs text-muted">
        PPh 21 di buku besar = kredit akun Hutang PPh 21 (22000-00).{" "}
        {payroll_access ? "Kolom slip gaji muncul bila klien memakai modul penggajian Layes." : "Rincian slip gaji hanya untuk grup HR Administrator di Odoo."}
      </p>
    </>
  );
}

function CreditTable({ clientId, year }: { clientId: number; year: number }) {
  const q = useQuery({ queryKey: ["credits", clientId, year], queryFn: () => api.credits(clientId, year) });
  if (q.error) return <div className="p-5"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>;
  if (q.isPending) return <Loading rows={6} />;
  const { lines, totals } = q.data;
  return (
    <>
      <Figures inset label={`Kredit pajak ${year}`} items={Object.entries(totals).map(([k, v]) => ({ label: k, value: `Rp ${rp(v, { zero: "0" })}` }))} />
      {lines.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line">
                <Th left>Tanggal</Th><Th left>Jenis</Th><Th left>Pemotong / pemungut</Th><Th left>Dokumen & keterangan</Th><Th>Jumlah</Th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id} className="border-b border-line align-top last:border-0">
                  <td className="num py-2.5 pr-3 pl-5 whitespace-nowrap">{tgl(l.date)}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{l.type.replace("Kredit Pajak ", "")}</td>
                  <td className="px-3 py-2.5">{l.partner || <span className="text-muted">–</span>}{l.partner_vat && <span className="num block text-2xs text-muted">{l.partner_vat}</span>}</td>
                  <td className="px-3 py-2.5"><span className="font-semibold">{l.move.name}</span>{l.ref && `, ${l.ref}`}<span className="block text-xs text-muted">{l.label}</span></td>
                  <td className="num py-2.5 pr-5 pl-3 text-right font-semibold">{rp(l.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title={`Belum ada kredit pajak di ${year}`}>Kredit pajak muncul dari debit akun Uang Muka Pajak PPh 22/23/25 (13601–13603).</Empty>
      )}
    </>
  );
}

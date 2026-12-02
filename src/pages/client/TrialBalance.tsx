import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { IconAlert, IconCheck, IconSearch } from "../../components/icons";
import { LedgerDrawer, type LedgerTarget } from "../../components/LedgerDrawer";
import { Card, ErrorState, Loading, Segmented } from "../../components/ui";
import { api } from "../../lib/api";
import { rp, tgl } from "../../lib/format";
import { usePeriod } from "../../lib/session";
import { useClientContext } from "./ClientLayout";
import { periodEnd } from "./Reports";
import { OffPeriodNote } from "../../components/PeriodNote";
import { Th } from "../../components/table";

export function TrialBalance() {
  const { clientId } = useClientContext();
  const [period] = usePeriod();
  const [params, setParams] = useSearchParams();
  const dateFrom = params.get("dari") || `${period.slice(0, 4)}-01-01`;
  const dateTo = params.get("sampai") || periodEnd(period);
  const targetMove = params.get("status") || "posted";
  const set = (k: string, v: string) => setParams((p) => { p.set(k, v); return p; }, { replace: true });
  const [search, setSearch] = useState("");
  const [ledger, setLedger] = useState<LedgerTarget | null>(null);

  const q = useQuery({
    queryKey: ["trial-balance", clientId, dateFrom, dateTo, targetMove],
    queryFn: () => api.trialBalance(clientId, dateFrom, dateTo, targetMove),
  });
  const rows = q.data?.rows.filter((r) => {
    const s = search.toLowerCase();
    return !s || (r.account ? `${r.account.code} ${r.account.name}` : r.name ?? "").toLowerCase().includes(s);
  });

  const own = (params.has("dari") && dateFrom !== `${period.slice(0, 4)}-01-01`) || (params.has("sampai") && dateTo !== periodEnd(period));

  return (
    <div className="space-y-4">
      {own && (
        <OffPeriodNote
          what={`periode ${tgl(dateFrom)} s.d. ${tgl(dateTo)}`}
          onReset={() => setParams((p) => { p.delete("dari"); p.delete("sampai"); return p; }, { replace: true })}
        />
      )}
      <Card
        pad={false}
        title={
          <div>
            <h2 className="text-base font-bold">Neraca saldo</h2>
            <p className="text-xs text-muted">Pilih akun untuk membuka buku besarnya</p>
          </div>
        }
        action={
          <label className="relative">
            <span className="sr-only">Cari akun</span>
            <IconSearch className="pointer-events-none absolute top-2 left-2.5 text-muted" width={16} height={16} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari kode / nama akun" className="field min-h-8 w-56 py-1 pl-8 text-xs" />
          </label>
        }
        toolbar={
          <>
            <span className="flex items-center gap-2 text-xs text-muted">
              <label htmlFor="tb-dari">Periode</label>
              <input id="tb-dari" type="date" value={dateFrom} onChange={(e) => e.target.value && set("dari", e.target.value)} className="field num min-h-8 w-36 py-1 text-xs" />
              <label htmlFor="tb-sampai">s.d.</label>
              <input id="tb-sampai" type="date" value={dateTo} onChange={(e) => e.target.value && set("sampai", e.target.value)} className="field num min-h-8 w-36 py-1 text-xs" />
            </span>
            <Segmented label="Status entri" value={targetMove} onChange={(v) => set("status", v)} options={[{ value: "posted", label: "Hanya terposting" }, { value: "all", label: "Termasuk draft" }]} />
          </>
        }
      >
        {q.error ? (
          <div className="p-5"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
        ) : q.isPending || !rows ? (
          <Loading rows={12} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line">
                  <Th left>Akun</Th><Th>Saldo awal</Th><Th>Debit</Th><Th>Kredit</Th><Th>Saldo akhir</Th>
                </tr>
              </thead>
              <tbody className="num">
                {rows.map((r, i) => {
                  const open = r.account ? () => setLedger({ accountId: r.account!.id, label: `${r.account!.code} ${r.account!.name}`, dateFrom, dateTo }) : undefined;
                  return (
                  <tr
                    key={r.account?.id ?? `x${i}`}
                    onClick={open}
                    className={`border-b border-line text-right last:border-0 ${r.account ? "cursor-pointer hover:bg-surface" : "bg-surface italic"}`}
                  >
                    <td className="py-2 pr-3 pl-5 text-left">
                      {r.account && open ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            open();
                          }}
                          aria-label={`Buka buku besar ${r.account.code} ${r.account.name}`}
                          className="-my-0.5 cursor-pointer rounded-sm py-0.5 text-left hover:underline"
                        >
                          <span className="font-semibold">{r.account.code}</span> {r.account.name}
                        </button>
                      ) : r.name}
                    </td>
                    <td className="px-3">{rp(r.opening)}</td>
                    <td className="px-3">{rp(r.debit)}</td>
                    <td className="px-3">{rp(r.credit)}</td>
                    <td className="py-2 pr-5 pl-3 font-semibold">{rp(r.closing)}</td>
                  </tr>
                  );
                })}
              </tbody>
              {!search && (
                <tfoot className="num">
                  <tr className="border-t-2 border-line text-right font-semibold">
                    <td className="py-3 pr-3 pl-5 text-left">
                      Total{" "}
                      {Math.abs(q.data.totals.closing) < 1 ? (
                        <span className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--ok-ink)]"><IconCheck width={13} height={13} strokeWidth={3} aria-hidden /> seimbang</span>
                      ) : (
                        <span className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--late-ink)]"><IconAlert width={13} height={13} strokeWidth={2.5} aria-hidden /> tidak seimbang</span>
                      )}
                    </td>
                    <td className="px-3">{rp(q.data.totals.opening, { zero: "0" })}</td>
                    <td className="px-3">{rp(q.data.totals.debit)}</td>
                    <td className="px-3">{rp(q.data.totals.credit)}</td>
                    <td className="pr-5 pl-3">{rp(q.data.totals.closing, { zero: "0" })}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Card>
      <LedgerDrawer clientId={clientId} target={ledger} targetMove={targetMove} onClose={() => setLedger(null)} />
    </div>
  );
}

import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { rp, tgl } from "../lib/format";
import { ErrorState, Loading, Overlay } from "./ui";

export interface LedgerTarget {
  accountId: number;
  label: string;
  dateFrom: string;
  dateTo: string;
}

/** Buku Besar satu akun (drill-down dari laporan / neraca saldo). */
export function LedgerDrawer({ clientId, target, targetMove, onClose }: {
  clientId: number;
  target: LedgerTarget | null;
  targetMove: string;
  onClose: () => void;
}) {
  const q = useQuery({
    queryKey: ["ledger", clientId, target, targetMove],
    queryFn: () => api.ledger(clientId, target!.accountId, target!.dateFrom, target!.dateTo, targetMove),
    enabled: !!target,
  });
  return (
    <Overlay
      open={!!target}
      onClose={onClose}
      variant="drawer"
      title={
        <div>
          <p className="text-xs text-muted">Buku besar</p>
          <h2 className="text-lg font-bold">{q.data ? `${q.data.account.code} ${q.data.account.name}` : target?.label}</h2>
          {target && <p className="text-xs text-muted">{tgl(target.dateFrom)} – {tgl(target.dateTo)}</p>}
        </div>
      }
    >
      {q.error ? (
        <div className="p-5"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
      ) : q.isPending ? (
        <Loading rows={10} />
      ) : (
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-card">
            <tr className="border-b border-line text-xs text-muted [&>th]:font-normal">
              <th className="py-2.5 pr-3 pl-6 text-left">Tanggal</th>
              <th className="px-3 text-left">Entri / keterangan</th>
              <th className="px-3 text-right">Debit</th>
              <th className="px-3 text-right">Kredit</th>
              <th className="pr-6 pl-3 text-right">Saldo</th>
            </tr>
          </thead>
          <tbody className="num">
            {q.data.lines.map((l, i) => (
              <tr key={i} className={`border-b border-line align-top ${l.opening ? "bg-surface font-semibold" : ""}`}>
                <td className="py-2 pr-3 pl-6 whitespace-nowrap">{l.opening ? "" : tgl(l.date)}</td>
                <td className="px-3 py-2">
                  {l.opening ? "Saldo awal" : (
                    <>
                      <span className="font-semibold">{l.move?.name}</span>
                      {l.partner && <span className="text-muted">, {l.partner}</span>}
                      {l.label !== l.move?.name && <span className="block text-xs text-muted">{l.label}</span>}
                    </>
                  )}
                </td>
                <td className="px-3 py-2 text-right">{rp(l.debit, { zero: "" })}</td>
                <td className="px-3 py-2 text-right">{rp(l.credit, { zero: "" })}</td>
                <td className="py-2 pr-6 pl-3 text-right font-semibold">{rp(l.balance, { zero: "0" })}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="num sticky bottom-0 bg-card">
            <tr className="border-t-2 border-line text-right font-semibold">
              <td colSpan={2} className="py-3 pl-6 text-left">Total & saldo akhir</td>
              <td className="px-3">{rp(q.data.totals.debit)}</td>
              <td className="px-3">{rp(q.data.totals.credit)}</td>
              <td className="pr-6 pl-3">{rp(q.data.totals.closing, { zero: "0" })}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </Overlay>
  );
}

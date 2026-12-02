import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ClientNotes } from "../../components/ClientNotes";
import { DeadlineTimeline } from "../../components/DeadlineTimeline";
import { FilingDialog } from "../../components/FilingDialog";
import { IconSpark } from "../../components/icons";
import { needsReminder, ReminderDialog } from "../../components/ReminderDialog";
import { TrendChart } from "../../components/TrendChart";
import { Card, Figures, ReportBadge, StatusBadge } from "../../components/ui";
import type { Obligation, ObligationCode } from "../../lib/api";
import { buildDeadlineLine, todayFrom } from "../../lib/deadlines";
import { isoDate, masa, relDays, rp, rpShort, shiftPeriod, tgl } from "../../lib/format";
import { useMe } from "../../lib/session";
import { useClientContext } from "./ClientLayout";

export function Overview() {
  const { client, clientId } = useClientContext();
  const me = useMe();
  const [filingFor, setFilingFor] = useState<ObligationCode | null>(null);
  const [reminding, setReminding] = useState(false);
  const ytd = client.monthly.filter((m) => m.month <= client.period);
  const profit = ytd.reduce((s, m) => s + m.profit, 0);
  const filingObligation = client.obligations.find((o) => o.code === filingFor);
  const today = todayFrom(client.obligations) ?? isoDate(new Date());
  const line = useMemo(() => buildDeadlineLine([client], client.period, today), [client, today]);
  const periodEnded = today >= `${shiftPeriod(client.period, 1)}-01`;
  const canRemind = me.ai && me.rights.edit && client.obligations.some((o) => needsReminder(o, periodEnded));

  return (
    <div className="space-y-6">
      {client.obligations.length > 0 && <DeadlineTimeline line={line} scope="client" />}

      <Card
        pad={false}
        title={`Kewajiban masa ${masa(client.period)}`}
        action={
          <div className="flex items-center gap-4">
            <Link to={`pajak?masa=${client.period}`} className="inline-block py-1 text-xs font-semibold text-accent-ink hover:underline">Rincian pajak setahun</Link>
            {canRemind && (
              <button type="button" onClick={() => setReminding(true)} className="btn btn-line btn-sm">
                <IconSpark /> Draf pengingat
              </button>
            )}
          </div>
        }
      >
        {client.obligations.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th className="py-2.5 pr-3 pl-5 text-left font-normal">Pajak</th>
                  <th className="px-3 text-right font-normal">Terutang masa ini</th>
                  <th className="px-3 text-right font-normal">Sisa belum disetor</th>
                  <th className="px-3 text-left font-normal">Setor</th>
                  <th className="px-3 text-left font-normal">Lapor SPT Masa</th>
                  <th className="pr-5 pl-3"><span className="sr-only">Aksi lapor</span></th>
                </tr>
              </thead>
              <tbody>
                {client.obligations.map((o) => (
                  <ObligationRow key={o.code} o={o} canEdit={me.rights.edit} onFiling={() => setFilingFor(o.code)} />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-6 text-sm text-muted">Bagan akun klien ini tidak memakai akun hutang pajak Layes.</p>
        )}
      </Card>

      <Figures
        label="Posisi keuangan"
        heading={
          <h2 className="text-base font-bold">
            Posisi
            <span className="block text-xs font-normal text-muted">per {tgl(today)}</span>
          </h2>
        }
        items={[
          { label: "Kas & bank", value: rpShort(client.position.cash), sub: `Rp ${rp(client.position.cash, { zero: "0" })}` },
          { label: "Piutang usaha", value: rpShort(client.position.receivable), sub: `Rp ${rp(client.position.receivable, { zero: "0" })}`, to: "umur" },
          { label: "Hutang usaha", value: rpShort(client.position.payable), sub: `Rp ${rp(client.position.payable, { zero: "0" })}`, to: "umur?jenis=hutang" },
        ]}
      />

      <div className="grid grid-cols-[minmax(0,1fr)_360px] items-start gap-6 max-xl:grid-cols-1">
        <Card
          className="min-w-0"
          title={`Pendapatan & biaya ${client.year}`}
          action={
            <p className="text-xs">
              <span className="text-muted">Laba (rugi) s.d. {masa(client.period)} </span>
              <b className="num font-semibold">Rp {rp(profit, { zero: "0" })}</b>
            </p>
          }
        >
          <TrendChart data={client.monthly} until={client.period} />
        </Card>
        <ClientNotes clientId={clientId} />
      </div>

      {reminding && (
        <ReminderDialog clientId={clientId} clientName={client.name} period={client.period} onClose={() => setReminding(false)} />
      )}
      {filingObligation && (
        <FilingDialog clientId={clientId} period={client.period} obligation={filingObligation} onClose={() => setFilingFor(null)} />
      )}
    </div>
  );
}

function ObligationRow({ o, canEdit, onFiling }: { o: Obligation; canEdit: boolean; onFiling: () => void }) {
  return (
    <tr className="border-b border-line align-top last:border-0">
      <th scope="row" className="py-3.5 pr-3 pl-5 text-left font-display text-base font-bold">{o.label}</th>
      <td className="num px-3 py-3.5 text-right">
        {o.amount < 0 ? <>Lebih bayar {rp(-o.amount)}</> : rp(o.amount, { zero: "0" })}
        {o.code === "ppn" && (
          <span className="block text-xs text-muted">keluaran {rp(o.output ?? 0, { zero: "0" })}, masukan {rp(o.input ?? 0, { zero: "0" })}</span>
        )}
      </td>
      <td className="num px-3 py-3.5 text-right">
        {rp(o.outstanding, { zero: "0" })}
        {o.arrears > 0 && <span className="block text-xs font-normal text-[var(--late-ink)]">termasuk tunggakan {rp(o.arrears)}</span>}
      </td>
      <td className="px-3 py-3.5 whitespace-nowrap">
        <StatusBadge status={o.status} size="sm" />
        {o.status !== "lunas" && o.status !== "nihil" && (
          <span className="num mt-1 block text-xs text-muted">{tgl(o.pay_deadline)}, {relDays(o.days_left)}</span>
        )}
      </td>
      <td className="px-3 py-3.5 whitespace-nowrap">
        <ReportBadge status={o.report_status} size="sm" />
        <span className="num mt-1 block text-xs text-muted">
          {o.filing
            ? <>Dilapor {tgl(o.filing.report_date)}{o.filing.bpe_number && `, BPE ${o.filing.bpe_number}`}</>
            : <>{tgl(o.report_deadline)}, {relDays(o.report_days_left)}</>}
        </span>
      </td>
      <td className="py-3 pr-5 pl-3 text-right">
        {(canEdit || o.filing) && (
          <button type="button" onClick={onFiling} aria-label={`${o.filing ? "Detail lapor" : "Tandai lapor"} ${o.label}`} className="btn btn-line btn-sm">
            {o.filing ? "Detail" : "Tandai lapor"}
          </button>
        )}
      </td>
    </tr>
  );
}

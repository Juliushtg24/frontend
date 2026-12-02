import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { DeadlineTimeline } from "../components/DeadlineTimeline";
import { IconSearch, IconX } from "../components/icons";
import { NoticeList } from "../components/Notifications";
import { Card, ErrorState, Loading, Pill, ReportBadge, Segmented, StatusBadge } from "../components/ui";
import type { ClientCard, ClientsResponse, ObligationCode } from "../lib/api";
import { buildDeadlineLine, type DeadlineLine, type PendingItem } from "../lib/deadlines";
import { masa, npwp, rp, tgl } from "../lib/format";
import { buildNotices, useReadNotices } from "../lib/notifications";
import { useClients } from "../lib/queries";
import { usePeriod } from "../lib/session";
import { STATUS, worstStatus } from "../lib/status";
import { useTitle } from "../lib/title";

const COLUMNS: { code: ObligationCode; label: string }[] = [
  { code: "ppn", label: "PPN" },
  { code: "pph21", label: "PPh 21" },
  { code: "pph23", label: "PPh 23" },
  { code: "pph4_2", label: "PPh 4(2)" },
];

type Group = "tindakan" | "menunggu" | "beres";
type Filter = "semua" | Group;

/**
 * Satu kelompok per klien. Perlu tindakan: terlambat / jatuh tempo ≤ 7 hari (setor atau lapor) atau ada draft.
 * Menunggu tenggat: masih ada yang belum disetor/dilapor, tenggat belum dekat. Beres: lunas / nihil semua.
 */
function group(c: ClientCard): Group {
  const w = worstStatus(c);
  const reportDue = c.obligations.some((o) => o.report_status === "terlambat" || o.report_status === "segera");
  if (w === "terlambat" || w === "segera" || reportDue || c.draft_entries > 0) return "tindakan";
  if (w === "belum") return "menunggu";
  return "beres";
}

export function Dashboard() {
  const [period] = usePeriod();
  const { data, error, isPending, refetch } = useClients(period);
  useTitle(`Semua klien, masa ${masa(period)}`);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-extrabold">Kewajiban pajak masa {masa(period)}</h1>
        {data && <Summary data={data} />}
      </header>
      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isPending ? (
        <Card><Loading rows={6} /></Card>
      ) : (
        <DashboardBody data={data} />
      )}
    </div>
  );
}

/** Ringkasan dalam satu kalimat, bukan empat kartu angka. */
function Summary({ data }: { data: ClientsResponse }) {
  const all = data.clients.flatMap((c) => c.obligations);
  const action = data.clients.filter((c) => group(c) === "tindakan").length;
  const outstanding = all.reduce((sum, o) => sum + o.outstanding, 0);
  const tracked = all.filter((o) => o.report_status !== "luar");
  const filed = tracked.filter((o) => o.report_status === "dilapor").length;
  const n = (v: number | string) => <b className="num font-semibold text-ink">{v}</b>;
  return (
    <p className="mt-1.5 max-w-[72ch] text-sm text-muted">
      {action ? <>{n(action)} dari {n(data.clients.length)} klien perlu tindakan.</> : <>Tidak ada klien yang perlu tindakan sekarang.</>}{" "}
      {outstanding > 0 ? <>{n(`Rp ${rp(outstanding)}`)} belum disetor</> : <>Semua pajak masa ini sudah disetor</>}, dan{" "}
      {n(filed)} dari {n(tracked.length)} SPT Masa sudah dilapor.
    </p>
  );
}

function DashboardBody({ data }: { data: ClientsResponse }) {
  const { read, markRead } = useReadNotices();
  const notices = useMemo(() => buildNotices(data), [data]);
  const line = useMemo(() => buildDeadlineLine(data.clients, data.period, data.today), [data]);
  const [deadline, setDeadline] = useState<string | null>(null);

  return (
    <>
      <DeadlineTimeline line={line} scope="clients" active={deadline} onSelect={setDeadline} />

      <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-6 max-xl:grid-cols-1">
        <ClientTable data={data} line={line} deadline={deadline} onClearDeadline={() => setDeadline(null)} />
        <Card
          pad={false}
          title={
            <h2 className="flex items-center gap-2 text-base font-bold">
              Perlu perhatian
              {notices.length > 0 && <Pill tone="line">{notices.length}</Pill>}
            </h2>
          }
          action={
            notices.some((n) => !read.has(n.id)) && (
              <button type="button" onClick={() => markRead(notices.map((n) => n.id))} className="cursor-pointer rounded-md py-1 text-xs font-semibold text-accent-ink hover:underline">
                Tandai dibaca
              </button>
            )
          }
        >
          <div className="max-h-[520px] overflow-auto">
            <NoticeList notices={notices} read={read} onOpen={(n) => markRead([n.id])} />
          </div>
        </Card>
      </div>
    </>
  );
}

function ClientTable({ data, line, deadline, onClearDeadline }: {
  data: ClientsResponse;
  line: DeadlineLine;
  deadline: string | null;
  onClearDeadline: () => void;
}) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>("semua");
  const [search, setSearch] = useState("");

  const counts = { semua: data.clients.length, tindakan: 0, menunggu: 0, beres: 0 };
  data.clients.forEach((c) => counts[group(c)]++);

  // Tenggat terpilih di garis: hanya klien & pajak yang masih tertunda di tenggat itu.
  const event = deadline === "lewat" ? null : line.events.find((e) => e.key === deadline);
  const focus: PendingItem[] | null = deadline === "lewat" ? line.overdue : event ? event.pending : null;
  const focusKeys = focus && new Set(focus.map((p) => `${p.clientId}:${p.obligation.code}`));
  const focusLabel = deadline === "lewat" ? "Lewat tenggat" : event && `${event.title}, ${tgl(event.date)}`;

  const rows = data.clients
    .filter((c) => c.name.toLowerCase().includes(search.toLowerCase()) || c.vat.includes(search))
    .filter((c) => (focus ? focus.some((p) => p.clientId === c.id) : filter === "semua" || group(c) === filter))
    .sort((a, b) => STATUS[worstStatus(a)].rank - STATUS[worstStatus(b)].rank || a.name.localeCompare(b.name));

  return (
    <Card
      pad={false}
      className="min-w-0"
      title="Status per klien"
      action={
        <label className="relative">
          <span className="sr-only">Cari klien atau NPWP</span>
          <IconSearch className="pointer-events-none absolute top-2 left-2.5 text-muted" width={16} height={16} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari klien / NPWP" className="field min-h-8 w-56 py-1 pl-8 text-xs" />
        </label>
      }
    >
      <div className="flex min-h-[52px] items-center border-b border-line px-5 py-2.5">
        {focus ? (
          <p className="flex flex-wrap items-center gap-2 text-sm" role="status">
            <span className="text-muted">Tenggat terpilih:</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-1 pr-1 pl-3 text-xs font-semibold text-accent-ink">
              {focusLabel}
              <button type="button" onClick={onClearDeadline} aria-label="Tampilkan semua klien" className="grid size-6 cursor-pointer place-items-center rounded-full hover:bg-card">
                <IconX width={14} height={14} />
              </button>
            </span>
            <span className="text-xs text-muted">{rows.length} klien</span>
          </p>
        ) : (
          <Segmented<Filter>
            label="Saring klien"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "semua", label: `Semua ${counts.semua}` },
              { value: "tindakan", label: `Perlu tindakan ${counts.tindakan}` },
              { value: "menunggu", label: `Menunggu tenggat ${counts.menunggu}` },
              { value: "beres", label: `Beres ${counts.beres}` },
            ]}
          />
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-2.5 pr-3 pl-5 font-normal">Klien</th>
              {COLUMNS.map((c) => (
                <th key={c.code} className="px-2 py-2.5 font-normal last:pr-5">{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr
                key={c.id}
                onClick={() => navigate(`/klien/${c.id}`)}
                className="cursor-pointer border-b border-line align-top transition-colors last:border-0 hover:bg-surface"
              >
                <td className="py-3.5 pr-3 pl-5">
                  <Link to={`/klien/${c.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold hover:underline">
                    {c.name}
                  </Link>
                  <div className="mt-1 flex items-center gap-2 text-2xs whitespace-nowrap text-muted">
                    {c.pkp ? <Pill>PKP</Pill> : <Pill tone="line">Non-PKP</Pill>}
                    {c.draft_entries > 0 && <Pill tone="accent">{c.draft_entries} draft</Pill>}
                    <span className="num">{npwp(c.vat)}</span>
                  </div>
                </td>
                {COLUMNS.map((col) => (
                  <ObligationCell key={col.code} client={c} code={col.code} dim={!!focusKeys && !focusKeys.has(`${c.id}:${col.code}`)} />
                ))}
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-sm text-muted">Tidak ada klien yang cocok.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function ObligationCell({ client, code, dim }: { client: ClientCard; code: ObligationCode; dim: boolean }) {
  const o = client.obligations.find((x) => x.code === code);
  if (!o) return <td className="px-2 py-3.5 text-muted">–</td>;
  const showAmount = o.status !== "nihil";
  return (
    <td className={`px-2 py-3.5 whitespace-nowrap transition-opacity last:pr-5 ${dim ? "opacity-35" : ""}`}>
      <StatusBadge status={o.status} size="sm" />
      {showAmount && (
        <p className="num mt-1 text-xs text-muted" title={o.outstanding ? `Sisa belum disetor Rp ${rp(o.outstanding)}` : undefined}>
          {o.amount < 0 ? `Lebih bayar ${rp(-o.amount)}` : rp(o.outstanding || o.amount, { zero: "0" })}
        </p>
      )}
      {o.report_status !== "belum" && (
        <p className="mt-1"><ReportBadge status={o.report_status} size="sm" /></p>
      )}
    </td>
  );
}

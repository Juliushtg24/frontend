import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useOutletContext, useParams } from "react-router";
import { IconLock } from "../../components/icons";
import { LockDateDialog } from "../../components/LockDateDialog";
import { Card, Empty, ErrorState, Loading, Pill } from "../../components/ui";
import type { ClientDetail } from "../../lib/api";
import { npwp, tgl } from "../../lib/format";
import { useClient } from "../../lib/queries";
import { useMe, usePeriod } from "../../lib/session";
import { useTitle } from "../../lib/title";

const TABS = [
  { to: "", label: "Ringkasan", end: true },
  { to: "pajak", label: "Pajak & lapor SPT" },
  { to: "laporan", label: "Laporan keuangan" },
  { to: "neraca-saldo", label: "Neraca saldo" },
  { to: "umur", label: "Piutang & hutang" },
  { to: "aset", label: "Aset tetap" },
  { to: "dokumen", label: "Dokumen" },
  { to: "koreksi-fiskal", label: "Koreksi fiskal" },
];

export interface ClientContext {
  client: ClientDetail;
  clientId: number;
}

export const useClientContext = () => useOutletContext<ClientContext>();

export function ClientLayout() {
  const me = useMe();
  const clientId = Number(useParams().clientId);
  const [period] = usePeriod();
  const [locking, setLocking] = useState(false);
  const allowed = me.clients.some((c) => c.id === clientId);
  const { data, error, isPending, refetch } = useClient(clientId, period, Number(period.slice(0, 4)));
  const section = useLocation().pathname.split("/")[3] ?? "";
  const clientName = me.clients.find((c) => c.id === clientId)?.name;
  useTitle(TABS.find((t) => t.to === section)?.label, clientName ?? "Klien tidak ditemukan");

  if (!allowed) {
    return (
      <Card>
        <Empty title="Klien tidak ditemukan">Klien ini tidak ada di daftar perusahaan yang boleh Anda akses di Odoo.</Empty>
      </Card>
    );
  }
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (isPending) return <Card><Loading rows={5} /></Card>;

  const facts = [
    { k: "NPWP", v: <span className="num">{npwp(data.vat)}</span> },
    { k: "KPP", v: data.kpp || "–" },
    { k: "Entri terakhir", v: tgl(data.last_entry_date) },
  ];

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-extrabold">{data.name}</h1>
          {data.pkp ? <Pill>PKP</Pill> : <Pill tone="line">Non-PKP</Pill>}
          {data.draft_entries > 0 && (
            <Link to="dokumen?status=draft" className="rounded-full hover:underline" title="Lihat dokumen draft">
              <Pill tone="accent">{data.draft_entries} dokumen draft</Pill>
            </Link>
          )}
        </div>
        <dl className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1 text-xs">
          {facts.map((f) => (
            <div key={f.k} className="flex gap-1.5">
              <dt className="text-muted">{f.k}</dt>
              <dd className="font-semibold">{f.v}</dd>
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <dt className="flex items-center gap-1 text-muted"><IconLock width={13} height={13} /> Tutup buku</dt>
            <dd className="font-semibold">
              {!data.lock_date && !data.tax_lock_date
                ? "Belum ada"
                : [data.tax_lock_date && `pajak s.d. ${tgl(data.tax_lock_date)}`, data.lock_date && `semua entri s.d. ${tgl(data.lock_date)}`].filter(Boolean).join(", ")}
              {me.rights.manage && (
                <button type="button" onClick={() => setLocking(true)} aria-label="Atur tutup buku" className="ml-1 cursor-pointer rounded-md px-1 py-1 font-semibold text-accent-ink hover:underline">
                  Atur
                </button>
              )}
            </dd>
          </div>
        </dl>
        <nav aria-label="Bagian klien" className="mt-5 flex gap-1 overflow-x-auto border-b border-line">
          {TABS.map((t) => (
            <NavLink
              key={t.to}
              to={{ pathname: t.to, search: `?masa=${period}` }}
              end={t.end}
              className="-mb-px border-b-[3px] border-transparent px-3 pt-1 pb-2.5 text-sm font-bold whitespace-nowrap text-muted transition-colors hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-ink"
            >
              {t.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <Outlet context={{ client: data, clientId } satisfies ClientContext} />
      {locking && (
        <LockDateDialog
          clientId={clientId}
          clientName={data.name}
          period={period}
          lockDate={data.lock_date}
          taxLockDate={data.tax_lock_date}
          draftEntries={data.draft_entries}
          onClose={() => setLocking(false)}
        />
      )}
    </div>
  );
}

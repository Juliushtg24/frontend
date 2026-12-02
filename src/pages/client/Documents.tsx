import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { IconChevronLeft, IconChevronRight, IconExternal, IconSearch } from "../../components/icons";
import { Th } from "../../components/table";
import { Card, Empty, ErrorState, Loading, Pill, Segmented } from "../../components/ui";
import { api, type DocumentQuery, type MoveType } from "../../lib/api";
import { rp, tgl } from "../../lib/format";
import { useClientContext } from "./ClientLayout";

type State = NonNullable<DocumentQuery["state"]>;
const PAGE = 25;
const TYPES: { value: "" | MoveType; label: string }[] = [
  { value: "", label: "Semua jenis" },
  { value: "out_invoice", label: "Faktur penjualan" },
  { value: "in_invoice", label: "Tagihan pembelian" },
  { value: "out_refund", label: "Retur penjualan" },
  { value: "in_refund", label: "Retur pembelian" },
  { value: "entry", label: "Jurnal" },
];
const PAYMENT: Record<string, { label: string; tone: "ok" | "soon" | "none" }> = {
  paid: { label: "Lunas", tone: "ok" },
  in_payment: { label: "Proses bayar", tone: "ok" },
  partial: { label: "Dibayar sebagian", tone: "soon" },
  not_paid: { label: "Belum dibayar", tone: "none" },
  reversed: { label: "Dibalik", tone: "none" },
  blocked: { label: "Diblokir", tone: "none" },
};

/** Dokumen akuntansi klien (baca saja). Draft perlu diposting di Odoo agar masuk laporan & pajak. */
export function Documents() {
  const { clientId } = useClientContext();
  const [params, setParams] = useSearchParams();
  const state = (params.get("status") as State) || "all";
  const type = params.get("jenis") || "";
  const page = Number(params.get("hal") || 1);
  const [search, setSearch] = useState(params.get("cari") || "");
  const q = params.get("cari") || "";
  const set = (changes: Record<string, string>) =>
    setParams((p) => {
      for (const [k, v] of Object.entries(changes)) v ? p.set(k, v) : p.delete(k);
      if (!("hal" in changes)) p.delete("hal");
      return p;
    }, { replace: true });

  useEffect(() => {
    if (search.trim() === q) return;
    const t = setTimeout(() => set({ cari: search.trim() }), 350);
    return () => clearTimeout(t);
    // set memakai update fungsional setParams, jadi cukup bereaksi pada teks pencarian
  }, [search, q]); // eslint-disable-line react-hooks/exhaustive-deps

  const query: DocumentQuery = { state, type, q, limit: PAGE, offset: (page - 1) * PAGE };
  const docs = useQuery({ queryKey: ["documents", clientId, query], queryFn: () => api.documents(clientId, query), placeholderData: keepPreviousData });
  const pages = docs.data ? Math.max(1, Math.ceil(docs.data.total / PAGE)) : 1;

  return (
    <Card
      pad={false}
      title={
        <Segmented<State>
          label="Status dokumen"
          value={state}
          onChange={(v) => set({ status: v === "all" ? "" : v })}
          options={[
            { value: "all", label: "Semua" },
            { value: "draft", label: `Draft${docs.data ? ` (${docs.data.counts.draft})` : ""}` },
            { value: "posted", label: "Terposting" },
          ]}
        />
      }
      action={
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="doc-type">Jenis dokumen</label>
          <select id="doc-type" value={type} onChange={(e) => set({ jenis: e.target.value })} className="field min-h-8 w-44 py-1 text-xs">
            {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <label className="relative">
            <span className="sr-only">Cari nomor, referensi atau mitra</span>
            <IconSearch className="pointer-events-none absolute top-2 left-2.5 text-muted" width={16} height={16} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nomor / mitra" className="field min-h-8 w-48 py-1 pl-8 text-xs" />
          </label>
        </div>
      }
    >
      {state === "draft" && (
        <p className="border-b border-line bg-surface px-5 py-2.5 text-xs text-muted">
          Dokumen draft belum masuk laporan keuangan maupun perhitungan pajak. Periksa lalu posting di Odoo, atau hapus bila tidak dipakai.
        </p>
      )}
      {docs.error ? (
        <div className="p-5"><ErrorState error={docs.error} onRetry={() => docs.refetch()} /></div>
      ) : docs.isPending ? (
        <Loading rows={8} />
      ) : docs.data.documents.length ? (
        <div className={`overflow-x-auto transition-opacity ${docs.isPlaceholderData ? "opacity-60" : ""}`}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line">
                <Th left>Nomor</Th><Th left>Tanggal</Th><Th left>Jenis</Th><Th left>Mitra & referensi</Th><Th>Jumlah</Th><Th left>Status</Th><Th>{""}</Th>
              </tr>
            </thead>
            <tbody>
              {docs.data.documents.map((d) => {
                const pay = d.payment_state ? PAYMENT[d.payment_state] : null;
                return (
                  <tr key={d.id} className="border-b border-line align-top last:border-0">
                    <td className="py-2.5 pr-3 pl-5 font-semibold whitespace-nowrap">{d.name}<span className="block text-2xs font-normal text-muted">{d.journal}</span></td>
                    <td className="num px-3 py-2.5 whitespace-nowrap">{tgl(d.date)}</td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap">{d.type_label}</td>
                    <td className="px-3 py-2.5">{d.partner || <span className="text-muted">–</span>}{d.ref && <span className="block text-xs text-muted">{d.ref}</span>}</td>
                    <td className="num px-3 py-2.5 text-right whitespace-nowrap">
                      <b>{rp(d.amount, { zero: "0" })}</b>
                      {d.residual !== null && d.residual > 0 && d.residual < d.amount && <span className="block text-2xs text-muted">sisa {rp(d.residual)}</span>}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {d.state === "draft" ? <Pill tone="accent">Draft</Pill> : pay ? (
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <span aria-hidden className="size-2 rounded-full" style={{ background: `var(--${pay.tone}-dot)` }} />
                          {pay.label}
                        </span>
                      ) : <span className="text-xs text-muted">Terposting</span>}
                      {d.due_date && d.state === "posted" && d.payment_state !== "paid" && <span className="num block text-2xs text-muted">jatuh tempo {tgl(d.due_date)}</span>}
                    </td>
                    <td className="py-2 pr-5 pl-3 text-right">
                      <a href={d.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold whitespace-nowrap text-accent-ink hover:bg-surface" title="Buka dokumen di Odoo (tab baru)">
                        Odoo <IconExternal width={14} height={14} />
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title={state === "draft" ? "Tidak ada dokumen draft" : "Tidak ada dokumen yang cocok"}>
          {state === "draft" ? "Semua dokumen klien ini sudah diposting." : "Ubah filter jenis atau kata pencarian."}
        </Empty>
      )}
      {docs.data && docs.data.total > PAGE && (
        <nav aria-label="Halaman dokumen" className="flex items-center justify-between border-t border-line px-5 py-3 text-xs">
          <span className="text-muted num">{(page - 1) * PAGE + 1}–{Math.min(page * PAGE, docs.data.total)} dari {docs.data.total}</span>
          <span className="flex items-center gap-1">
            <button type="button" disabled={page <= 1} onClick={() => set({ hal: String(page - 1) })} aria-label="Halaman sebelumnya" className="btn btn-line btn-sm w-8 px-0"><IconChevronLeft /></button>
            <span className="num px-2">{page} / {pages}</span>
            <button type="button" disabled={page >= pages} onClick={() => set({ hal: String(page + 1) })} aria-label="Halaman berikutnya" className="btn btn-line btn-sm w-8 px-0"><IconChevronRight /></button>
          </span>
        </nav>
      )}
    </Card>
  );
}

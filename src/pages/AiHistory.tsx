import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { IconAlert, IconChevronLeft, IconChevronRight } from "../components/icons";
import { Th } from "../components/table";
import { useToast } from "../components/Toast";
import { Card, Empty, ErrorState, Figures, Loading, Overlay, Pill, Segmented } from "../components/ui";
import { api, ApiError, type AiFeature, type AiHistoryQuery, type AiStatus, type AiUsage } from "../lib/api";
import { masa, ribuan, tgl, waktu } from "../lib/format";
import { useMe } from "../lib/session";
import { useTitle } from "../lib/title";

const PAGE = 25;
const STATUS: Record<AiStatus, { label: string; cls: string }> = {
  ok: { label: "Berhasil", cls: "text-[var(--ok-ink)]" },
  error: { label: "Gagal", cls: "text-[var(--late-ink)]" },
  limited: { label: "Ditolak batas harian", cls: "text-[var(--soon-ink)]" },
};

/** Riwayat permintaan asisten AI: milik sendiri, atau semua staf untuk Accounting Administrator (+ batas harian). */
export function AiHistory() {
  useTitle("Riwayat asisten AI");
  const me = useMe();
  const [params, setParams] = useSearchParams();
  const scope = params.get("lingkup") === "semua" ? "all" : "mine";
  const feature = (params.get("fitur") || "") as AiFeature | "";
  const status = (params.get("status") || "") as AiStatus | "";
  const clientId = params.get("klien") ? Number(params.get("klien")) : "";
  const page = Number(params.get("hal") || 1);
  const [openId, setOpenId] = useState<number | null>(null);
  const set = (changes: Record<string, string>) =>
    setParams((p) => {
      for (const [k, v] of Object.entries(changes)) v ? p.set(k, v) : p.delete(k);
      if (!("hal" in changes)) p.delete("hal");
      return p;
    }, { replace: true });

  const query: AiHistoryQuery = { scope, feature, status, client_id: clientId, limit: PAGE, offset: (page - 1) * PAGE };
  const history = useQuery({ queryKey: ["ai-history", query], queryFn: () => api.aiHistory(query), placeholderData: keepPreviousData });
  const data = history.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;
  const all = scope === "all";

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-extrabold">Riwayat asisten AI</h1>
        <p className="mt-1 text-sm text-muted">
          Setiap permintaan baca bukti lapor dan draf pengingat, termasuk yang gagal atau ditolak batas harian. Usulan AI
          tersimpan di sini walau tidak dipakai.
        </p>
      </header>

      {data && <UsageFigures usage={data.usage} canManage={data.can_manage} provider={me.ai_provider} />}

      <Card
        pad={false}
        title={
          data?.can_manage ? (
            <Segmented
              label="Riwayat siapa"
              value={scope}
              onChange={(v) => set({ lingkup: v === "all" ? "semua" : "" })}
              options={[{ value: "mine", label: "Saya" }, { value: "all", label: "Semua staf" }]}
            />
          ) : (
            <h2 className="text-base font-bold">Permintaan saya</h2>
          )
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Select label="Fitur" value={feature} onChange={(v) => set({ fitur: v })} options={[
              ["", "Semua fitur"], ["filing_extract", "Baca bukti lapor"], ["reminder_draft", "Draf pengingat"],
            ]} />
            <Select label="Status" value={status} onChange={(v) => set({ status: v })} options={[
              ["", "Semua status"], ["ok", "Berhasil"], ["error", "Gagal"], ["limited", "Ditolak batas"],
            ]} />
            <Select label="Klien" value={String(clientId)} onChange={(v) => set({ klien: v })} options={[
              ["", "Semua klien"], ...me.clients.map((c): [string, string] => [String(c.id), c.name]),
            ]} />
          </div>
        }
      >
        {history.error ? (
          <div className="p-5"><ErrorState error={history.error} onRetry={() => history.refetch()} /></div>
        ) : history.isPending ? (
          <Loading rows={6} />
        ) : data!.logs.length ? (
          <div className={`overflow-x-auto transition-opacity ${history.isPlaceholderData ? "opacity-60" : ""}`}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line">
                  <Th left>Waktu</Th>{all && <Th left>Staf</Th>}<Th left>Klien</Th><Th left>Permintaan</Th><Th left>Status</Th><Th>Token</Th><Th>{""}</Th>
                </tr>
              </thead>
              <tbody>
                {data!.logs.map((l) => (
                  <tr
                    key={l.id}
                    onClick={() => setOpenId(l.id)}
                    className="cursor-pointer border-b border-line align-top last:border-0 hover:bg-surface"
                  >
                    <td className="num py-2.5 pr-3 pl-5 whitespace-nowrap">{waktu(l.created)}</td>
                    {all && <td className="px-3 py-2.5 whitespace-nowrap">{l.user.name}</td>}
                    <td className="px-3 py-2.5">{l.client.name}</td>
                    <td className="px-3 py-2.5">
                      <span className="font-semibold">{l.feature_label}</span>
                      <span className="block text-xs text-muted">{l.summary}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusText status={l.status} />
                      {l.error && <span className="block max-w-72 truncate text-2xs text-muted" title={l.error}>{l.error}</span>}
                    </td>
                    <td className="num px-3 py-2.5 text-right whitespace-nowrap">
                      {l.status === "ok" ? ribuan(l.tokens.input + l.tokens.output) : "–"}
                      {l.model && <span className="block text-2xs text-muted">{l.model}</span>}
                    </td>
                    <td className="py-2.5 pr-5 pl-3 text-right">
                      <button type="button" onClick={(e) => { e.stopPropagation(); setOpenId(l.id); }} aria-label={`Rincian ${l.feature_label} ${waktu(l.created)}`} className="rounded-lg p-1 text-muted hover:bg-card hover:text-ink">
                        <IconChevronRight width={16} height={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Belum ada permintaan AI">
            {feature || status || clientId ? "Tidak ada yang cocok dengan filter ini." : "Riwayat muncul setelah memakai \"Isi dari bukti\" atau \"Draf pengingat\"."}
          </Empty>
        )}
        {data && data.total > PAGE && (
          <nav aria-label="Halaman riwayat" className="flex items-center justify-between border-t border-line px-5 py-3 text-xs">
            <span className="num text-muted">{(page - 1) * PAGE + 1}–{Math.min(page * PAGE, data.total)} dari {data.total}</span>
            <span className="flex items-center gap-1">
              <button type="button" disabled={page <= 1} onClick={() => set({ hal: String(page - 1) })} aria-label="Halaman sebelumnya" className="btn btn-line btn-sm w-8 px-0"><IconChevronLeft /></button>
              <span className="num px-2">{page} / {pages}</span>
              <button type="button" disabled={page >= pages} onClick={() => set({ hal: String(page + 1) })} aria-label="Halaman berikutnya" className="btn btn-line btn-sm w-8 px-0"><IconChevronRight /></button>
            </span>
          </nav>
        )}
      </Card>

      {openId !== null && <LogDrawer id={openId} showUser={all} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  const id = `ai-filter-${label.toLowerCase()}`;
  return (
    <>
      <label className="sr-only" htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="field min-h-8 w-40 py-1 text-xs">
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </>
  );
}

function StatusText({ status }: { status: AiStatus }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${s.cls}`}>
      {status !== "ok" && <IconAlert width={13} height={13} aria-hidden />}
      {s.label}
    </span>
  );
}

/** Pemakaian hari ini + batas harian; Accounting Administrator bisa mengubah batasnya. */
function UsageFigures({ usage, canManage, provider }: { usage: AiUsage; canManage: boolean; provider: string | null }) {
  const [editing, setEditing] = useState(false);
  const unlimited = usage.limit === 0;
  const left = Math.max(0, usage.limit - usage.used);
  return (
    <Figures
      label="Pemakaian AI hari ini"
      items={[
        {
          label: "Pemakaian Anda hari ini",
          value: unlimited ? `${usage.used} permintaan` : `${usage.used} dari ${usage.limit}`,
          sub: unlimited ? "tanpa batas" : `sisa ${left} permintaan`,
          tone: !unlimited && left === 0 ? "late" : undefined,
        },
        {
          label: "Batas harian per staf",
          value: editing ? <LimitForm current={usage.limit} onDone={() => setEditing(false)} /> : unlimited ? "Tanpa batas" : `${usage.limit} permintaan`,
          sub: canManage && !editing ? (
            <button type="button" onClick={() => setEditing(true)} className="cursor-pointer font-bold text-accent-ink hover:underline">Ubah batas</button>
          ) : "hanya permintaan berhasil yang dihitung",
        },
        { label: "Layanan AI", value: provider ?? "Tidak aktif", sub: provider ? "dipanggil dari server Odoo" : "kunci API belum diisi di server" },
      ]}
    />
  );
}

function LimitForm({ current, onDone }: { current: number; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [value, setValue] = useState(String(current));
  const save = useMutation({
    mutationFn: (n: number) => api.setAiLimit(n),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["ai-history"] });
      toast(r.daily_limit ? `Batas harian AI: ${r.daily_limit} permintaan per staf.` : "Batas harian AI dihapus.");
      onDone();
    },
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(value);
    if (Number.isInteger(n) && n >= 0) save.mutate(n);
  }
  return (
    <form onSubmit={submit} className="flex items-center gap-2 font-sans text-sm font-normal">
      <label className="sr-only" htmlFor="ai-limit">Batas harian per staf (0 = tanpa batas)</label>
      <input id="ai-limit" type="number" min={0} max={10000} step={1} value={value} onChange={(e) => setValue(e.target.value)} className="field num min-h-8 w-24 py-1" autoFocus />
      <button type="submit" disabled={save.isPending} className="btn btn-primary btn-sm">Simpan</button>
      <button type="button" onClick={onDone} className="btn btn-line btn-sm">Batal</button>
      {save.error && <span role="alert" className="text-xs text-[var(--late-ink)]">{save.error instanceof ApiError ? save.error.message : "Gagal menyimpan."}</span>}
    </form>
  );
}

/** Rincian satu permintaan: hasil lengkap (isian form / draf pesan) apa adanya saat dibuat. */
function LogDrawer({ id, showUser, onClose }: { id: number; showUser: boolean; onClose: () => void }) {
  const toast = useToast();
  const log = useQuery({ queryKey: ["ai-log", id], queryFn: () => api.aiLog(id) });
  const d = log.data;
  const r = d?.result;
  const title = d ? (
    <div>
      <h2 className="text-lg font-extrabold">{d.feature_label}</h2>
      <p className="mt-0.5 text-xs text-muted">{d.client.name}, {d.summary}</p>
    </div>
  ) : "Rincian permintaan AI";

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Disalin.");
    } catch {
      toast("Tidak bisa menyalin otomatis; pilih teks lalu salin manual.");
    }
  }

  return (
    <Overlay open variant="drawer" onClose={onClose} title={title}>
      {log.error ? (
        <div className="p-6"><ErrorState error={log.error} onRetry={() => log.refetch()} /></div>
      ) : !d ? (
        <Loading rows={6} />
      ) : (
        <div className="space-y-5 p-6">
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-4 text-sm">
            <Meta label="Waktu" value={waktu(d.created)} />
            {showUser && <Meta label="Staf" value={d.user.name} />}
            <Meta label="Status" value={<StatusText status={d.status} />} />
            <Meta label="Model" value={d.model ?? "–"} />
            <Meta label="Durasi" value={d.duration_ms ? `${(d.duration_ms / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} detik` : "–"} />
            <Meta label="Token masuk / keluar" value={d.status === "ok" ? `${ribuan(d.tokens.input)} / ${ribuan(d.tokens.output)}` : "–"} />
          </dl>

          {d.error && (
            <p role="alert" className="rounded-field bg-[var(--late-bg)] px-3.5 py-2.5 text-sm text-[var(--late-ink)]">{d.error}</p>
          )}
          {d.status === "limited" && (
            <p className="rounded-field bg-[var(--soon-bg)] px-3.5 py-2.5 text-sm text-[var(--soon-ink)]">
              Ditolak sebelum dikirim ke layanan AI karena batas harian staf sudah tercapai.
            </p>
          )}

          {r?.warnings && r.warnings.length > 0 && <Warnings items={r.warnings} />}

          {d.feature === "reminder_draft" && r?.body && (
            <section className="space-y-3">
              {r.facts && (
                <div className="rounded-field border border-line bg-surface px-3.5 py-2.5">
                  <p className="label">Data dari Odoo yang dipakai</p>
                  <ul className="space-y-1 text-xs">
                    {r.facts.map((f) => (
                      <li key={f.text} className="num flex items-start gap-2">
                        <Pill>{f.kind === "setor" ? "Setor" : "Lapor"}</Pill>
                        <span>{f.text.replace(/^(Setor|Lapor SPT Masa) /, "")}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <div className="mb-1 flex items-center justify-between gap-3">
                  <p className="label mb-0">
                    Draf {r.channel === "email" ? "email" : "WhatsApp"} <span className="font-normal">(sebelum diedit staf)</span>
                  </p>
                  <button type="button" onClick={() => copy(r.subject ? `${r.subject}\n\n${r.body}` : r.body!)} className="btn btn-line btn-sm">Salin</button>
                </div>
                {r.subject && <p className="mb-2 text-sm"><span className="text-muted">Subjek: </span><b>{r.subject}</b></p>}
                <pre className="rounded-field border border-line bg-card px-4 py-3 font-sans text-sm leading-relaxed whitespace-pre-wrap">{r.body}</pre>
              </div>
            </section>
          )}

          {d.feature === "filing_extract" && r?.fields && (
            <section className="space-y-3">
              {r.document && (
                <p className="text-sm">
                  <span className="text-muted">Dokumen terbaca: </span>
                  {[r.document.kind_label, r.document.tax_label, r.document.period && `masa ${masa(r.document.period)}`, r.document.taxpayer_name].filter(Boolean).join(", ")}
                </p>
              )}
              <dl className="grid grid-cols-2 gap-4 rounded-field border border-line px-4 py-3 text-sm">
                <Meta label="Tanggal lapor" value={tgl(r.fields.report_date)} />
                <Meta label="Nomor BPE" value={r.fields.bpe_number || "–"} />
                <Meta label="NTPN" value={r.fields.ntpn || "–"} />
                <Meta label="Tanggal setor" value={tgl(r.fields.payment_date)} />
                {r.fields.note && <div className="col-span-2"><Meta label="Catatan" value={r.fields.note} /></div>}
              </dl>
              <p className="text-2xs text-muted">Isian yang diusulkan AI; yang akhirnya disimpan staf bisa berbeda (lihat checklist lapor SPT klien).</p>
            </section>
          )}
        </div>
      )}
    </Overlay>
  );
}

function Meta({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className="num font-semibold">{value}</dd>
    </div>
  );
}

function Warnings({ items }: { items: string[] }) {
  return (
    <ul className="space-y-1 rounded-field bg-[var(--soon-bg)] px-3.5 py-2.5 text-xs text-[var(--soon-ink)]">
      {items.map((w) => (
        <li key={w} className="flex items-start gap-2">
          <IconAlert width={14} height={14} className="mt-0.5 flex-none" /> <span>{w}</span>
        </li>
      ))}
    </ul>
  );
}


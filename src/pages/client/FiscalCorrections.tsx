import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { IconEdit, IconPlus, IconSpark, IconTrash } from "../../components/icons";
import { ReportTable } from "../../components/ReportTable";
import { Card, Empty, ErrorState, Figures, Loading, Overlay, Pill } from "../../components/ui";
import { api, ApiError, type CorrectionInput, type FiscalCorrection } from "../../lib/api";
import { parseRupiah, rp } from "../../lib/format";
import { useMe, usePeriod } from "../../lib/session";
import { useClientContext } from "./ClientLayout";
import { OffPeriodNote } from "../../components/PeriodNote";
import { Th, YearPicker } from "../../components/table";
import { useToast } from "../../components/Toast";

export function FiscalCorrections() {
  const { clientId } = useClientContext();
  const me = useMe();
  const qc = useQueryClient();
  const [period] = usePeriod();
  const [params, setParams] = useSearchParams();
  const year = Number(params.get("tahun") || period.slice(0, 4));
  const [editing, setEditing] = useState<FiscalCorrection | "new" | null>(null);
  const toast = useToast();

  const q = useQuery({ queryKey: ["corrections", clientId, year], queryFn: () => api.corrections(clientId, year) });
  const fiscal = useQuery({
    queryKey: ["report", clientId, "fiskal", `${year}-12-31`, "posted"],
    queryFn: () => api.report(clientId, "fiskal", `${year}-12-31`, "posted"),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["corrections", clientId] });
    qc.invalidateQueries({ queryKey: ["report", clientId, "fiskal"] });
  };
  const generate = useMutation({
    mutationFn: () => api.generateCorrections(clientId, year),
    onSuccess: (d) => {
      refresh();
      toast(`${d.corrections.filter((c) => c.auto).length} koreksi otomatis dihitung ulang untuk ${year}.`);
    },
  });
  const remove = useMutation({
    mutationFn: (c: FiscalCorrection) => api.deleteCorrection(clientId, c.id),
    onSuccess: (_, c) => {
      refresh();
      toast(`Koreksi "${c.name}" dihapus.`);
    },
  });

  const pph29 = fiscal.data?.lines.find((l) => l.name.startsWith("PPh PASAL 29"))?.values.total;
  const netFiscal = fiscal.data?.lines.find((l) => l.name === "PENGHASILAN NETO FISKAL")?.values.total;
  const canEdit = me.rights.manage;
  // Tahun berjalan: penyusutan komersial baru s.d. jurnal terposting, fiskal dihitung setahun penuh.
  const provisional = year === new Date().getFullYear();

  return (
    <div className="space-y-4">
      {params.has("tahun") && year !== Number(period.slice(0, 4)) && (
        <OffPeriodNote what={`tahun pajak ${year}`} onReset={() => setParams((p) => { p.delete("tahun"); return p; }, { replace: true })} />
      )}
      <Figures
        label={`Ringkasan koreksi fiskal ${year}`}
        items={[
          { label: "Koreksi positif", value: q.data ? `Rp ${rp(q.data.totals.positif, { zero: "0" })}` : "…", sub: "menambah laba fiskal" },
          { label: "Koreksi negatif", value: q.data ? `Rp ${rp(q.data.totals.negatif, { zero: "0" })}` : "…", sub: "mengurangi laba fiskal" },
          { label: "Penghasilan neto fiskal", value: netFiscal === undefined ? "…" : `Rp ${rp(netFiscal, { zero: "0" })}`, sub: provisional ? `${year}, sementara (tahun berjalan)` : `tahun pajak ${year}` },
          {
            label: "PPh Pasal 29",
            value: pph29 === undefined ? "…" : `Rp ${rp(pph29, { zero: "0" })}`,
            sub: pph29 !== undefined && pph29 < 0 ? "lebih bayar" : "kurang bayar, setor sebelum lapor SPT Tahunan",
            tone: pph29 !== undefined && pph29 > 0 ? "soon" : undefined,
          },
        ]}
      />

      {(generate.error || remove.error) && <ErrorState error={generate.error ?? remove.error} />}

      <Card
        pad={false}
        title={
          <div>
            <h2 className="text-base font-bold">Koreksi fiskal {year}</h2>
            <p className="text-xs text-muted">Lampiran SPT 1771, dari laba komersial ke penghasilan neto fiskal</p>
          </div>
        }
        toolbar={
          <>
            <YearPicker year={year} onChange={(y) => setParams((p) => { p.set("tahun", String(y)); return p; }, { replace: true })} />
            {provisional && (
              <p className="text-xs text-muted">
                Tahun berjalan: selisih penyusutan baru final setelah penyusutan Desember diposting.
              </p>
            )}
          </>
        }
        action={
          <div className="flex items-center gap-2">
            {canEdit && (
              <>
                <button type="button" onClick={() => generate.mutate()} disabled={generate.isPending} className="btn btn-line btn-sm" title="Selisih penyusutan komersial vs fiskal, pelepasan aset, akun non-fiskal">
                  <IconSpark /> {generate.isPending ? "Menghitung…" : "Hitung otomatis"}
                </button>
                <button type="button" onClick={() => setEditing("new")} className="btn btn-primary btn-sm">
                  <IconPlus /> Tambah koreksi
                </button>
              </>
            )}
          </div>
        }
      >
        {!canEdit && (
          <p className="border-b border-line bg-surface px-5 py-2.5 text-xs text-muted">
            Anda hanya bisa melihat. Menambah atau mengubah koreksi butuh grup Accounting Administrator di Odoo.
          </p>
        )}
        {q.error ? (
          <div className="p-5"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
        ) : q.isPending ? (
          <Loading rows={5} />
        ) : q.data.corrections.length ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line">
                <Th left>Keterangan</Th><Th left>Akun</Th><Th left>Jenis</Th><Th>Jumlah</Th>{canEdit && <Th>{""}</Th>}
              </tr>
            </thead>
            <tbody>
              {q.data.corrections.map((c) => (
                <tr key={c.id} className="border-b border-line align-top last:border-0">
                  <td className="py-2.5 pr-3 pl-5">
                    {c.name}
                    {c.auto && <span className="ml-2"><Pill tone="accent">otomatis</Pill></span>}
                  </td>
                  <td className="px-3 py-2.5 text-xs">{c.account ? <><span className="font-semibold">{c.account.code}</span> {c.account.name}</> : "–"}</td>
                  <td className="px-3 py-2.5 text-xs whitespace-nowrap">{c.kind === "positif" ? "+ Positif" : "− Negatif"}</td>
                  <td className="num px-3 py-2.5 text-right font-semibold last:pr-5">{rp(c.amount)}</td>
                  {canEdit && (
                    <td className="py-2 pr-5 pl-3 text-right whitespace-nowrap">
                      {c.auto ? (
                        <span className="text-2xs text-muted" title="Dibuat ulang tiap kali Hitung otomatis dijalankan">dari data aset/akun</span>
                      ) : (
                        <>
                          <button type="button" onClick={() => setEditing(c)} aria-label={`Ubah ${c.name}`} className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-surface hover:text-ink"><IconEdit width={16} height={16} /></button>
                          <button
                            type="button"
                            onClick={() => confirm(`Hapus koreksi "${c.name}"?`) && remove.mutate(c)}
                            aria-label={`Hapus ${c.name}`}
                            className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-[var(--late-bg)] hover:text-[var(--late-ink)]"
                          >
                            <IconTrash width={16} height={16} />
                          </button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty title={`Belum ada koreksi fiskal untuk ${year}`}>
            {canEdit ? "Jalankan Hitung otomatis untuk selisih penyusutan & akun non-fiskal, lalu tambahkan koreksi manual bila perlu." : "Belum ada koreksi yang dicatat."}
          </Empty>
        )}
      </Card>

      <Card pad={false} title={`Perhitungan PPh Badan ${year}`}>
        {fiscal.error ? (
          <div className="p-5"><ErrorState error={fiscal.error} onRetry={() => fiscal.refetch()} /></div>
        ) : fiscal.isPending ? (
          <Loading rows={8} />
        ) : (
          <>
            <ReportTable report={fiscal.data} />
            <p className="border-t border-line px-5 py-3 text-2xs text-muted">
              Tarif 22% dengan fasilitas Pasal 31E (omzet ≤ Rp 50 M), tanpa kompensasi kerugian. Konfirmasi angka sebelum dipakai di SPT.
            </p>
          </>
        )}
      </Card>

      {editing && (
        <CorrectionForm
          clientId={clientId}
          year={year}
          correction={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            toast(editing === "new" ? "Koreksi fiskal ditambahkan." : "Koreksi fiskal disimpan.");
            refresh();
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function CorrectionForm({ clientId, year, correction, onClose, onSaved }: {
  clientId: number;
  year: number;
  correction: FiscalCorrection | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const accounts = useQuery({ queryKey: ["accounts", clientId, "pl"], queryFn: () => api.accounts(clientId, "income,expense"), staleTime: 300_000 });
  const save = useMutation({
    mutationFn: (body: CorrectionInput) =>
      correction ? api.updateCorrection(clientId, correction.id, body) : api.createCorrection(clientId, body),
    onSuccess: onSaved,
  });
  const [amountText, setAmountText] = useState(correction ? rp(correction.amount, { zero: "0" }) : "");
  const [amountTouched, setAmountTouched] = useState(false);
  const amount = parseRupiah(amountText);
  const amountError = !amountText.trim() ? "Isi jumlah koreksi." : amount === null ? "Tulis tanpa desimal, mis. 1.500.000." : amount <= 0 ? "Jumlah harus lebih dari 0." : null;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (amountError || amount === null) {
      setAmountTouched(true);
      e.currentTarget.querySelector<HTMLInputElement>("#amount")?.focus();
      return;
    }
    const f = new FormData(e.currentTarget);
    save.mutate({
      year,
      account_id: Number(f.get("account_id")),
      kind: f.get("kind") as "positif" | "negatif",
      amount,
      name: String(f.get("name")).trim(),
    });
  }

  return (
    <Overlay
      open
      onClose={onClose}
      title={correction ? "Ubah koreksi fiskal" : `Tambah koreksi fiskal ${year}`}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn btn-line">Batal</button>
          <button type="submit" form="correction-form" disabled={save.isPending} className="btn btn-primary">
            {save.isPending ? "Menyimpan…" : "Simpan"}
          </button>
        </>
      }
    >
      <form id="correction-form" onSubmit={submit} className="space-y-4 p-6">
        {save.error && (
          <p role="alert" className="rounded-field bg-[var(--late-bg)] px-3.5 py-2.5 text-sm font-semibold text-[var(--late-ink)]">
            {save.error instanceof ApiError ? save.error.message : "Gagal menyimpan."}
          </p>
        )}
        <div>
          <label className="label" htmlFor="name">Keterangan</label>
          <input id="name" name="name" required defaultValue={correction?.name} placeholder="mis. Biaya jamuan tanpa daftar nominatif" className="field" />
        </div>
        <div>
          <label className="label" htmlFor="account_id">Akun laba rugi</label>
          <select id="account_id" name="account_id" required defaultValue={correction?.account?.id ?? ""} className="field" disabled={accounts.isPending}>
            <option value="" disabled>{accounts.isPending ? "Memuat akun…" : "Pilih akun"}</option>
            {accounts.data?.accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.code} {a.name}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <fieldset>
            <legend className="label">Jenis</legend>
            <div className="flex gap-4 pt-1.5 text-sm">
              {(["positif", "negatif"] as const).map((k) => (
                <label key={k} className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="kind" value={k} defaultChecked={(correction?.kind ?? "positif") === k} className="accent-[var(--accent-ink)]" />
                  {k === "positif" ? "Positif (+)" : "Negatif (−)"}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="label" htmlFor="amount">Jumlah (Rp)</label>
            <input
              id="amount"
              name="amount"
              inputMode="numeric"
              autoComplete="off"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              onBlur={() => setAmountTouched(true)}
              aria-invalid={amountTouched && !!amountError}
              aria-describedby="amount-hint"
              className="field num text-right aria-invalid:border-[var(--late-ink)]"
            />
            <p id="amount-hint" className={`num mt-1 text-right text-2xs ${amountTouched && amountError ? "font-semibold text-[var(--late-ink)]" : "text-muted"}`}>
              {amountTouched && amountError ? amountError : amount ? `Rp ${rp(amount)}` : "Rupiah bulat, mis. 1.500.000"}
            </p>
          </div>
        </div>
      </form>
    </Overlay>
  );
}

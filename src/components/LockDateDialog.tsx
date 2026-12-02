import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api, ApiError } from "../lib/api";
import { isoDate, masa, tgl } from "../lib/format";
import { useToast } from "./Toast";
import { Overlay } from "./ui";

/** Tutup buku klien: kunci entri (fiscalyear_lock_date) dan kunci pajak (tax_lock_date) di Odoo. */
export function LockDateDialog({ clientId, clientName, period, lockDate, taxLockDate, draftEntries, onClose }: {
  clientId: number;
  clientName: string;
  period: string;
  lockDate: string | false;
  taxLockDate: string | false;
  draftEntries: number;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [fiscal, setFiscal] = useState(lockDate || "");
  const [tax, setTax] = useState(taxLockDate || "");
  const periodEnd = isoDate(new Date(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0));
  const yesterday = isoDate(new Date(Date.now() - 86_400_000));
  const save = useMutation({
    mutationFn: () => api.setLockDates(clientId, { fiscalyear_lock_date: fiscal || null, tax_lock_date: tax || null }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["client", clientId] });
      qc.invalidateQueries({ queryKey: ["clients"] });
      toast(`Tutup buku ${clientName} disimpan.`);
      onClose();
    },
  });
  const unchanged = fiscal === (lockDate || "") && tax === (taxLockDate || "");
  const unlocking = (lockDate && (!fiscal || fiscal < lockDate)) || (taxLockDate && (!tax || tax < taxLockDate));

  function submit(e: FormEvent) {
    e.preventDefault();
    if (unlocking && !confirm("Tanggal kunci dimundurkan atau dihapus, jadi entri periode itu bisa diubah lagi. Lanjutkan?")) return;
    save.mutate();
  }

  return (
    <Overlay
      open
      onClose={onClose}
      title={<div><h2 className="text-lg font-extrabold">Tutup buku</h2><p className="mt-0.5 text-xs text-muted">{clientName}</p></div>}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn btn-line">Batal</button>
          <button type="submit" form="lock-form" disabled={save.isPending || unchanged} className="btn btn-primary">
            {save.isPending ? "Menyimpan…" : "Simpan"}
          </button>
        </>
      }
    >
      <form id="lock-form" onSubmit={submit} className="space-y-5 p-6">
        {save.error && (
          <p role="alert" className="rounded-field bg-[var(--late-bg)] px-3.5 py-2.5 text-sm font-semibold text-[var(--late-ink)]">
            {save.error instanceof ApiError ? save.error.message : "Gagal menyimpan."}
          </p>
        )}
        {draftEntries > 0 && (
          <p className="rounded-field bg-[var(--soon-bg)] px-3.5 py-2.5 text-xs text-[var(--soon-ink)]">
            Ada {draftEntries} dokumen draft. Periode yang masih punya draft tidak bisa dikunci; posting atau hapus dulu di Odoo.
          </p>
        )}
        <LockField
          id="tax_lock"
          label="Kunci pajak s.d."
          help="Faktur & jurnal yang memuat pajak tidak bisa diubah sampai tanggal ini. Pasang setelah SPT Masa dilapor."
          value={tax}
          max={yesterday}
          onChange={setTax}
          suggestion={periodEnd <= yesterday ? { label: `Akhir masa ${masa(period)}`, value: periodEnd } : undefined}
        />
        <LockField
          id="fiscal_lock"
          label="Kunci semua entri s.d."
          help="Semua jurnal sampai tanggal ini terkunci (kecuali dengan pengecualian kunci di Odoo). Biasanya setelah laporan keuangan final."
          value={fiscal}
          max={yesterday}
          onChange={setFiscal}
          suggestion={periodEnd <= yesterday ? { label: `Akhir masa ${masa(period)}`, value: periodEnd } : undefined}
        />
        <p className="text-2xs text-muted">Hanya Accounting Administrator. Kunci permanen (hard lock) tetap diatur di Odoo karena tidak bisa dibuka lagi.</p>
      </form>
    </Overlay>
  );
}

function LockField({ id, label, help, value, max, onChange, suggestion }: {
  id: string;
  label: string;
  help: string;
  value: string;
  max: string;
  onChange: (v: string) => void;
  suggestion?: { label: string; value: string };
}) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="flex items-center gap-2">
        <input id={id} type="date" value={value} max={max} onChange={(e) => onChange(e.target.value)} aria-describedby={`${id}-help`} className="field num w-44" />
        {suggestion && suggestion.value !== value && (
          <button type="button" onClick={() => onChange(suggestion.value)} className="btn btn-line btn-sm">{suggestion.label}</button>
        )}
        {value && (
          <button type="button" onClick={() => onChange("")} className="cursor-pointer text-xs font-bold text-muted hover:text-ink">Buka kunci</button>
        )}
      </div>
      <p id={`${id}-help`} className="mt-1 text-2xs text-muted">
        {value ? <>Terkunci s.d. <b className="text-ink">{tgl(value)}</b>. </> : "Tidak dikunci. "}
        {help}
      </p>
    </div>
  );
}

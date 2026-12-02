import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { api, ApiError, readAttachment, type FilingExtract, type FilingInput, type Obligation } from "../lib/api";
import { isoDate, masa, relDays, rp, sisaKuota, tgl } from "../lib/format";
import { useMe } from "../lib/session";
import { IconAlert, IconPaperclip, IconSpark, IconTrash } from "./icons";
import { useToast } from "./Toast";
import { Overlay, Pill, ReportBadge, StatusBadge } from "./ui";

const ACCEPT = "application/pdf,image/png,image/jpeg";
const MAX_MB = 10;

type Field = "report_date" | "bpe_number" | "ntpn" | "payment_date" | "note";

/** Tandai / ubah / batalkan lapor SPT Masa satu kewajiban. Tanpa hak edit: hanya menampilkan data lapor.
 *  Dengan asisten AI aktif: bukti lapor yang baru dipilih bisa dibaca untuk mengisi kolom (staf tetap memeriksa). */
export function FilingDialog({ clientId, period, obligation, onClose }: {
  clientId: number;
  period: string;
  obligation: Obligation;
  onClose: () => void;
}) {
  const me = useMe();
  const qc = useQueryClient();
  const filing = obligation.filing;
  const canEdit = me.rights.edit;
  const [file, setFile] = useState<File | null>(null);
  const [dropAttachment, setDropAttachment] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<Field, string>>({
    report_date: filing?.report_date ?? isoDate(new Date()),
    bpe_number: filing?.bpe_number ?? "",
    ntpn: filing?.ntpn ?? "",
    payment_date: filing?.payment_date ?? "",
    note: filing?.note ?? "",
  });
  /** Kolom yang terakhir diisi AI dan belum diubah staf. */
  const [aiFilled, setAiFilled] = useState<Set<Field>>(new Set());
  const [aiResult, setAiResult] = useState<FilingExtract | null>(null);

  const toast = useToast();
  const what = `SPT Masa ${obligation.label} ${masa(period)}`;
  const done = (message: string) => () => {
    qc.invalidateQueries({ queryKey: ["clients"] });
    qc.invalidateQueries({ queryKey: ["client", clientId] });
    qc.invalidateQueries({ queryKey: ["filings", clientId] });
    toast(message);
    onClose();
  };
  const save = useMutation({
    mutationFn: (body: FilingInput) => (filing ? api.updateFiling(clientId, filing.id, body) : api.createFiling(clientId, body)),
    onSuccess: done(filing ? `Data lapor ${what} disimpan.` : `${what} ditandai sudah lapor.`),
  });
  const remove = useMutation({ mutationFn: () => api.deleteFiling(clientId, filing!.id), onSuccess: done(`Tanda lapor ${what} dibatalkan.`) });
  const extract = useMutation({
    mutationFn: async (f: File) =>
      api.extractFiling(clientId, { period, obligation: obligation.code, attachment: await readAttachment(f) }),
    onSuccess: (r) => {
      const filled = { ...r.fields };
      if (filled.note && values.note.trim() && !values.note.includes(filled.note)) filled.note = `${values.note.trim()}\n${filled.note}`;
      setValues((v) => ({ ...v, ...filled }));
      setAiFilled(new Set(Object.keys(r.fields) as Field[]));
      setAiResult(r);
    },
  });

  const change = (k: Field) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setValues((v) => ({ ...v, [k]: e.target.value }));
    setAiFilled((s) => (s.has(k) ? new Set([...s].filter((x) => x !== k)) : s));
  };

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body: FilingInput = {
      report_date: values.report_date,
      bpe_number: values.bpe_number.trim(),
      ntpn: values.ntpn.trim(),
      payment_date: values.payment_date || null,
      note: values.note.trim(),
    };
    if (!filing) Object.assign(body, { period, obligation: obligation.code });
    if (file) body.attachment = await readAttachment(file);
    else if (dropAttachment) body.attachment = null;
    save.mutate(body);
  }

  function pick(next: File | undefined) {
    setFileError(null);
    setAiResult(null);
    extract.reset();
    if (!next) return setFile(null);
    if (!ACCEPT.split(",").includes(next.type)) return setFileError("Bukti lapor harus PDF, PNG atau JPG.");
    if (next.size > MAX_MB * 1024 * 1024) return setFileError(`Ukuran maksimal ${MAX_MB} MB.`);
    setFile(next);
  }

  const error = save.error ?? remove.error;
  const title = (
    <div>
      <h2 className="text-lg font-extrabold">Lapor SPT Masa {obligation.label}</h2>
      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
        Masa {masa(period)}, tenggat lapor <b className="text-ink">{tgl(obligation.report_deadline)}</b>
        {!filing && <span>({relDays(obligation.report_days_left)})</span>}
      </p>
    </div>
  );
  const fieldClass = (k: Field, num = true) => `field ${num ? "num" : ""} ${aiFilled.has(k) ? "bg-accent-soft" : ""}`;
  const label = (k: Field, text: string, optional = false) => (
    <label className="label flex items-center gap-1.5" htmlFor={k}>
      {text} {optional && <span className="font-normal">(opsional)</span>}
      {aiFilled.has(k) && <Pill tone="accent">diisi AI</Pill>}
    </label>
  );

  return (
    <Overlay
      open
      onClose={onClose}
      title={title}
      footer={
        canEdit ? (
          <>
            {filing && (
              <button
                type="button"
                onClick={() => confirm(`Batalkan tanda lapor SPT ${obligation.label} masa ${masa(period)}? Bukti lapor ikut dihapus.`) && remove.mutate()}
                disabled={remove.isPending}
                className="btn btn-line mr-auto text-[var(--late-ink)]"
              >
                <IconTrash /> Batalkan lapor
              </button>
            )}
            <button type="button" onClick={onClose} className="btn btn-line">Batal</button>
            <button type="submit" form="filing-form" disabled={save.isPending || extract.isPending} className="btn btn-primary">
              {save.isPending ? "Menyimpan…" : filing ? "Simpan" : "Tandai sudah lapor"}
            </button>
          </>
        ) : (
          <button type="button" onClick={onClose} className="btn btn-line">Tutup</button>
        )
      }
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-surface px-6 py-3 text-xs">
        <span className="flex items-center gap-2">
          <span className="text-muted">Setor</span> <StatusBadge status={obligation.status} size="sm" />
          {obligation.outstanding > 0 && <span className="num text-muted">sisa {rp(obligation.outstanding)}</span>}
        </span>
        <span className="flex items-center gap-2">
          <span className="text-muted">Lapor</span> <ReportBadge status={obligation.report_status} size="sm" />
        </span>
      </div>

      {canEdit ? (
        <form id="filing-form" onSubmit={submit} className="space-y-4 p-6">
          {error && (
            <p role="alert" className="rounded-field bg-[var(--late-bg)] px-3.5 py-2.5 text-sm font-semibold text-[var(--late-ink)]">
              {error instanceof ApiError ? error.message : "Gagal menyimpan."}
            </p>
          )}
          {obligation.status !== "lunas" && obligation.status !== "nihil" && (
            <p className="rounded-field bg-[var(--soon-bg)] px-3.5 py-2.5 text-xs text-[var(--soon-ink)]">
              Buku besar masih mencatat sisa {obligation.label} yang belum disetor. SPT tetap bisa ditandai dilapor; status setor
              berubah sendiri setelah setoran diposting di Odoo.
            </p>
          )}

          <div>
            <label htmlFor="attachment" className="label">Bukti lapor (PDF/JPG/PNG, maks. {MAX_MB} MB)</label>
            {filing?.attachment && !file && !dropAttachment && (
              <div className="mb-2 flex items-center justify-between gap-3 rounded-field border border-line px-3 py-2 text-sm">
                <a href={api.filingAttachmentUrl(clientId, filing.id)} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-2 font-semibold text-accent-ink hover:underline">
                  <IconPaperclip width={16} height={16} className="flex-none" /> <span className="truncate">{filing.attachment.name}</span>
                </a>
                <button type="button" onClick={() => setDropAttachment(true)} className="cursor-pointer text-xs font-bold text-muted hover:text-[var(--late-ink)]">Hapus</button>
              </div>
            )}
            {dropAttachment && !file && (
              <p className="mb-2 text-xs text-muted">
                Bukti lama akan dihapus saat disimpan.{" "}
                <button type="button" onClick={() => setDropAttachment(false)} className="cursor-pointer font-bold text-accent-ink underline">Urungkan</button>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <input id="attachment" type="file" accept={ACCEPT} onChange={(e) => pick(e.target.files?.[0])} aria-describedby={fileError ? "file-error" : undefined} className="block min-w-0 flex-1 text-sm file:mr-3 file:cursor-pointer file:rounded-full file:border-2 file:border-line file:bg-card file:px-3 file:py-1 file:text-xs file:font-bold file:text-ink hover:file:border-ink" />
              {me.ai && file && (
                <button type="button" onClick={() => extract.mutate(file)} disabled={extract.isPending} className="btn btn-line btn-sm">
                  <IconSpark /> {extract.isPending ? "Membaca bukti…" : aiResult ? "Baca ulang" : "Isi dari bukti"}
                </button>
              )}
            </div>
            {fileError && <p id="file-error" role="alert" className="mt-1 text-xs font-semibold text-[var(--late-ink)]">{fileError}</p>}
            {me.ai && file && !aiResult && !extract.error && (
              <p className="mt-1.5 text-2xs text-muted">
                "Isi dari bukti" mengirim file ini ke layanan AI {me.ai_provider} untuk dibaca. Tidak ada yang tersimpan sebelum Anda menyimpan form.
              </p>
            )}
            {extract.error && (
              <p role="alert" className="mt-2 rounded-field bg-[var(--late-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--late-ink)]">
                {extract.error instanceof ApiError ? extract.error.message : "Gagal membaca bukti."}
              </p>
            )}
            {aiResult && <ExtractSummary result={aiResult} />}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              {label("report_date", "Tanggal lapor")}
              <input id="report_date" type="date" required max={isoDate(new Date())} value={values.report_date} onChange={change("report_date")} className={fieldClass("report_date")} />
            </div>
            <div>
              {label("bpe_number", "Nomor BPE / tanda terima")}
              <input id="bpe_number" value={values.bpe_number} onChange={change("bpe_number")} placeholder="dari Coretax" className={fieldClass("bpe_number")} autoComplete="off" />
            </div>
            <div>
              {label("ntpn", "NTPN setoran", true)}
              <input id="ntpn" value={values.ntpn} onChange={change("ntpn")} maxLength={32} className={`${fieldClass("ntpn")} uppercase`} autoComplete="off" />
            </div>
            <div>
              {label("payment_date", "Tanggal setor", true)}
              <input id="payment_date" type="date" value={values.payment_date} onChange={change("payment_date")} className={fieldClass("payment_date")} />
            </div>
          </div>
          <div>
            {label("note", "Catatan")}
            <textarea id="note" rows={2} value={values.note} onChange={change("note")} placeholder="mis. SPT pembetulan ke-1, nihil, dsb." className={fieldClass("note", false)} />
          </div>
          {filing && <p className="text-2xs text-muted">Terakhir diubah {filing.user}, {tgl(filing.updated.slice(0, 10))}.</p>}
        </form>
      ) : filing ? (
        <dl className="grid grid-cols-2 gap-4 p-6 text-sm">
          {[
            ["Tanggal lapor", tgl(filing.report_date)],
            ["Nomor BPE", filing.bpe_number || "–"],
            ["NTPN", filing.ntpn || "–"],
            ["Tanggal setor", tgl(filing.payment_date)],
          ].map(([k, v]) => (
            <div key={k}><dt className="label">{k}</dt><dd className="num font-semibold">{v}</dd></div>
          ))}
          {filing.note && <div className="col-span-2"><dt className="label">Catatan</dt><dd>{filing.note}</dd></div>}
          {filing.attachment && (
            <div className="col-span-2">
              <a href={api.filingAttachmentUrl(clientId, filing.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 font-semibold text-accent-ink hover:underline">
                <IconPaperclip width={16} height={16} /> {filing.attachment.name}
              </a>
            </div>
          )}
        </dl>
      ) : (
        <p className="p-6 text-sm text-muted">Belum ditandai dilapor. Menandai lapor SPT butuh grup Accounting (Bookkeeper) di Odoo.</p>
      )}
    </Overlay>
  );
}

/** Ringkasan hasil baca AI di bawah unggahan: dokumen apa, berapa kolom terisi, dan peringatan dari server. */
function ExtractSummary({ result }: { result: FilingExtract }) {
  const n = Object.keys(result.fields).length;
  const doc = result.document;
  const about = [doc.kind_label, doc.tax_label, doc.period && `masa ${masa(doc.period)}`, doc.taxpayer_name].filter(Boolean).join(", ");
  return (
    <div className="mt-2 space-y-2" aria-live="polite">
      <p className="flex items-start gap-2 rounded-field bg-accent-soft px-3.5 py-2.5 text-xs text-accent-ink">
        <IconSpark width={16} height={16} className="mt-px flex-none" />
        <span>
          Dibaca AI: {about}.{" "}
          {n ? <><b>{n} kolom diisi</b>, ditandai "diisi AI". Cocokkan dengan dokumen sebelum menyimpan.</> : "Tidak ada kolom yang bisa diisi dari dokumen ini."}
          {result.usage.limit > 0 && <span className="mt-1 block text-2xs">{sisaKuota(result.usage)}</span>}
        </span>
      </p>
      {result.warnings.length > 0 && (
        <ul className="space-y-1 rounded-field bg-[var(--soon-bg)] px-3.5 py-2.5 text-xs text-[var(--soon-ink)]">
          {result.warnings.map((w) => (
            <li key={w} className="flex items-start gap-2">
              <IconAlert width={14} height={14} className="mt-0.5 flex-none" /> <span>{w}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

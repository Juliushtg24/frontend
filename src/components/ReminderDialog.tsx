import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api, ApiError, type Obligation, type ReminderChannel, type ReminderDraft } from "../lib/api";
import { Link } from "react-router";
import { masa, sisaKuota } from "../lib/format";
import { useMe } from "../lib/session";
import { IconAlert, IconExternal, IconSpark } from "./icons";
import { useToast } from "./Toast";
import { Overlay, Pill, Segmented } from "./ui";

/** Kewajiban yang layak diingatkan ke klien: sisa setor, atau lapor SPT yang belum (setelah masa berakhir). */
export function needsReminder(o: Obligation, periodEnded: boolean) {
  const unpaid = ["belum", "segera", "terlambat"].includes(o.status) && o.outstanding > 0;
  const unreported = periodEnded && ["belum", "segera", "terlambat"].includes(o.report_status);
  return unpaid || unreported;
}

/** Draf pesan pengingat setor/lapor ke klien oleh AI dari data buku besar. Tidak menyimpan dan tidak mengirim:
 *  staf mengedit, lalu menyalin atau membuka WhatsApp / email sendiri. */
export function ReminderDialog({ clientId, clientName, period, onClose }: {
  clientId: number;
  clientName: string;
  period: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const me = useMe();
  const [channel, setChannel] = useState<ReminderChannel>("whatsapp");
  const [instructions, setInstructions] = useState("");
  const [draft, setDraft] = useState<ReminderDraft | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  const generate = useMutation({
    mutationFn: () => api.reminderDraft(clientId, { period, channel, instructions: instructions.trim() || undefined }),
    onSuccess: (r) => {
      setDraft(r);
      setSubject(r.subject ?? "");
      setBody(r.body);
    },
  });

  // Saluran yang dipakai untuk tombol kirim = saluran draf terakhir, bukan pilihan yang baru diubah.
  const sendChannel = draft?.channel ?? channel;
  const sendUrl = draft
    ? sendChannel === "whatsapp"
      ? `https://wa.me/${draft.contact.whatsapp ?? ""}?text=${encodeURIComponent(body)}`
      : `mailto:${draft.contact.email ?? ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    : null;

  async function copy() {
    const text = sendChannel === "email" && subject ? `${subject}\n\n${body}` : body;
    try {
      await navigator.clipboard.writeText(text);
      toast("Draf disalin.");
    } catch {
      toast("Tidak bisa menyalin otomatis; pilih teks lalu salin manual.");
    }
  }

  const title = (
    <div>
      <h2 className="text-lg font-extrabold">Draf pengingat ke klien</h2>
      <p className="mt-0.5 text-xs text-muted">{clientName}, masa {masa(period)}</p>
    </div>
  );

  return (
    <Overlay
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn btn-line mr-auto">Tutup</button>
          {draft && (
            <>
              <button type="button" onClick={copy} className="btn btn-line">Salin</button>
              <a href={sendUrl!} target="_blank" rel="noreferrer" className="btn btn-primary">
                {sendChannel === "whatsapp" ? "Buka WhatsApp" : "Buka email"} <IconExternal />
              </a>
            </>
          )}
        </>
      }
    >
      <div className="space-y-4 p-6">
        <div>
          <span className="label">Saluran</span>
          <Segmented
            label="Saluran pesan"
            value={channel}
            onChange={setChannel}
            options={[{ value: "whatsapp", label: "WhatsApp" }, { value: "email", label: "Email" }]}
          />
        </div>
        <div>
          <label className="label" htmlFor="reminder-instructions">Instruksi tambahan <span className="font-normal">(opsional)</span></label>
          <textarea
            id="reminder-instructions"
            rows={2}
            maxLength={500}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="mis. minta faktur pajak masukan Oktober, nada lebih tegas"
            className="field"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => generate.mutate()} disabled={generate.isPending} className="btn btn-primary btn-sm">
            <IconSpark /> {generate.isPending ? "Menulis draf…" : draft ? "Buat ulang" : "Buat draf"}
          </button>
          {!draft && !generate.isPending && (
            <p className="min-w-0 flex-1 text-2xs text-muted">
              Isi draf diambil dari setoran dan lapor SPT masa ini yang belum beres. Nama klien dan kewajiban pajaknya dikirim ke
              layanan AI {me.ai_provider}; NPWP tidak.
            </p>
          )}
          {draft && !generate.isPending && (
            <p className="min-w-0 flex-1 text-2xs text-muted">
              {sisaKuota(draft.usage)} Draf asli tersimpan di{" "}
              <Link to="/riwayat-ai" className="font-bold text-accent-ink hover:underline">Riwayat AI</Link>.
            </p>
          )}
        </div>

        {generate.error && (
          <p role="alert" className="rounded-field bg-[var(--late-bg)] px-3.5 py-2.5 text-sm font-semibold text-[var(--late-ink)]">
            {generate.error instanceof ApiError ? generate.error.message : "Gagal membuat draf."}
          </p>
        )}

        {draft && (
          <>
            <div className="rounded-field border border-line bg-surface px-3.5 py-2.5">
              <p className="label">Data dari Odoo yang dipakai</p>
              <ul className="space-y-1 text-xs">
                {draft.facts.map((f) => (
                  <li key={f.text} className="num flex items-start gap-2">
                    <Pill>{f.kind === "setor" ? "Setor" : "Lapor"}</Pill>
                    <span>{f.text.replace(/^(Setor|Lapor SPT Masa) /, "")}</span>
                  </li>
                ))}
              </ul>
            </div>
            {draft.warnings.length > 0 && (
              <ul role="alert" className="space-y-1 rounded-field bg-[var(--soon-bg)] px-3.5 py-2.5 text-xs text-[var(--soon-ink)]">
                {draft.warnings.map((w) => (
                  <li key={w} className="flex items-start gap-2">
                    <IconAlert width={14} height={14} className="mt-0.5 flex-none" /> <span>{w}</span>
                  </li>
                ))}
              </ul>
            )}
            {draft.channel === "email" && (
              <div>
                <label className="label" htmlFor="reminder-subject">Subjek</label>
                <input id="reminder-subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="field" />
              </div>
            )}
            <div>
              <label className="label flex items-center gap-1.5" htmlFor="reminder-body">
                Pesan <Pill tone="accent">draf AI, periksa sebelum kirim</Pill>
              </label>
              <textarea id="reminder-body" rows={11} value={body} onChange={(e) => setBody(e.target.value)} className="field leading-relaxed" />
              <p className="mt-1 text-2xs text-muted">
                {sendChannel === "whatsapp"
                  ? draft.contact.whatsapp
                    ? `Buka WhatsApp mengarah ke nomor klien di Odoo (${draft.contact.phone}).`
                    : "Nomor telepon klien belum diisi di Odoo; pilih kontak sendiri di WhatsApp."
                  : draft.contact.email
                    ? `Buka email mengarah ke ${draft.contact.email} (email klien di Odoo).`
                    : "Email klien belum diisi di Odoo; isi penerima sendiri."}
              </p>
            </div>
          </>
        )}
      </div>
    </Overlay>
  );
}

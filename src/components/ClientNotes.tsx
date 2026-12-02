import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api, ApiError, type Note } from "../lib/api";
import { tgl } from "../lib/format";
import { useMe } from "../lib/session";
import { IconEdit, IconPin, IconTrash } from "./icons";
import { useToast } from "./Toast";
import { Card, Empty, ErrorState, Loading, Pill } from "./ui";

/** Catatan tim per klien: tersimpan di Odoo, terlihat semua staf yang punya akses ke klien. */
export function ClientNotes({ clientId, className = "" }: { clientId: number; className?: string }) {
  const me = useMe();
  const qc = useQueryClient();
  const key = ["notes", clientId];
  const q = useQuery({ queryKey: key, queryFn: () => api.notes(clientId) });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const toast = useToast();
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);

  const add = useMutation({
    mutationFn: (body: string) => api.createNote(clientId, { body }),
    onSuccess: () => {
      setDraft("");
      refresh();
      toast("Catatan ditambahkan.");
    },
  });
  const update = useMutation({
    mutationFn: ({ id, ...body }: { id: number; body?: string; pinned?: boolean }) => api.updateNote(clientId, id, body),
    onSuccess: (_, v) => {
      setEditing(null);
      refresh();
      toast(v.body !== undefined ? "Catatan disimpan." : v.pinned ? "Catatan disematkan." : "Sematan catatan dilepas.");
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteNote(clientId, id),
    onSuccess: () => {
      refresh();
      toast("Catatan dihapus.");
    },
  });
  const error = add.error ?? update.error ?? remove.error;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (draft.trim()) add.mutate(draft.trim());
  }

  return (
    <Card
      pad={false}
      className={className}
      title={
        <h2 className="flex items-center gap-2 text-base font-extrabold">
          Catatan tim {q.data && q.data.notes.length > 0 && <Pill tone="line">{q.data.notes.length}</Pill>}
        </h2>
      }
    >
      {me.rights.edit && (
        <form onSubmit={submit} className="border-b border-line p-4">
          <label htmlFor={`note-new-${clientId}`} className="sr-only">Catatan baru</label>
          <textarea
            id={`note-new-${clientId}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.ctrlKey || e.metaKey) && submit(e)}
            rows={2}
            placeholder="Tindak lanjut, kontak klien, kondisi khusus…"
            className="field resize-y text-sm"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-2xs text-muted">Terlihat semua staf. Ctrl+Enter untuk simpan.</span>
            <button type="submit" disabled={!draft.trim() || add.isPending} className="btn btn-primary btn-sm">
              {add.isPending ? "Menyimpan…" : "Tambah catatan"}
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="mx-4 mt-3 rounded-field bg-[var(--late-bg)] px-3 py-2 text-xs font-semibold text-[var(--late-ink)]">{error instanceof ApiError ? error.message : "Gagal menyimpan catatan."}</p>}
      {q.error ? (
        <div className="p-4"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
      ) : q.isPending ? (
        <Loading rows={2} />
      ) : q.data.notes.length ? (
        <ul className="max-h-[420px] divide-y divide-line overflow-auto">
          {q.data.notes.map((n) =>
            editing === n.id ? (
              <NoteEditor key={n.id} note={n} pending={update.isPending} onCancel={() => setEditing(null)} onSave={(body) => update.mutate({ id: n.id, body })} />
            ) : (
              <li key={n.id} className={`group px-4 py-3 ${n.pinned ? "bg-accent-soft/50" : ""}`}>
                <p className="text-sm whitespace-pre-line">{n.body}</p>
                <div className="mt-1.5 flex items-center gap-2 text-2xs text-muted">
                  {n.pinned && <span className="inline-flex items-center gap-1 font-bold text-accent-ink"><IconPin width={12} height={12} /> Disematkan</span>}
                  <span>{n.author.name}, {tgl(n.created.slice(0, 10))}{n.updated && " (diubah)"}</span>
                  {me.rights.edit && (
                    <span className="ml-auto flex gap-0.5 opacity-60 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                      <button type="button" onClick={() => update.mutate({ id: n.id, pinned: !n.pinned })} aria-label={n.pinned ? "Lepas sematan" : "Sematkan"} title={n.pinned ? "Lepas sematan" : "Sematkan di atas"} className="grid size-7 cursor-pointer place-items-center rounded-md hover:bg-surface hover:text-ink">
                        <IconPin width={14} height={14} />
                      </button>
                      {n.can_edit && (
                        <>
                          <button type="button" onClick={() => setEditing(n.id)} aria-label="Ubah catatan" className="grid size-7 cursor-pointer place-items-center rounded-md hover:bg-surface hover:text-ink"><IconEdit width={14} height={14} /></button>
                          <button type="button" onClick={() => confirm("Hapus catatan ini?") && remove.mutate(n.id)} aria-label="Hapus catatan" className="grid size-7 cursor-pointer place-items-center rounded-md hover:bg-[var(--late-bg)] hover:text-[var(--late-ink)]"><IconTrash width={14} height={14} /></button>
                        </>
                      )}
                    </span>
                  )}
                </div>
              </li>
            ),
          )}
        </ul>
      ) : (
        <Empty title="Belum ada catatan">Catat tindak lanjut atau kondisi khusus klien supaya rekan satu tim tahu.</Empty>
      )}
    </Card>
  );
}

function NoteEditor({ note, pending, onCancel, onSave }: { note: Note; pending: boolean; onCancel: () => void; onSave: (body: string) => void }) {
  const [body, setBody] = useState(note.body);
  return (
    <li className="px-4 py-3">
      <label htmlFor={`note-${note.id}`} className="sr-only">Ubah catatan</label>
      <textarea id={`note-${note.id}`} value={body} onChange={(e) => setBody(e.target.value)} rows={3} autoFocus className="field text-sm" />
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="btn btn-line btn-sm">Batal</button>
        <button type="button" disabled={!body.trim() || pending} onClick={() => onSave(body.trim())} className="btn btn-primary btn-sm">Simpan</button>
      </div>
    </li>
  );
}

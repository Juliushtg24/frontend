// Notifikasi dashboard: diturunkan dari data /clients (status kewajiban masa + pekerjaan tertunda).
// Status "sudah dibaca" disimpan di localStorage per user, per masa.
import { useCallback, useSyncExternalStore } from "react";
import type { ClientsResponse } from "./api";
import { rp, tgl } from "./format";
import { useMe } from "./session";

export type Severity = "late" | "soon" | "info";

export interface Notice {
  id: string;
  clientId: number;
  clientName: string;
  severity: Severity;
  title: string;
  detail: string;
  to: string;
}

const SEVERITY_RANK: Record<Severity, number> = { late: 0, soon: 1, info: 2 };

export function buildNotices(data: ClientsResponse): Notice[] {
  const notices: Notice[] = [];
  for (const c of data.clients) {
    for (const o of c.obligations) {
      const base = { clientId: c.id, clientName: c.name, to: `/klien/${c.id}/pajak?masa=${data.period}` };
      if (o.status === "terlambat") {
        notices.push({
          ...base,
          id: `${data.period}:${c.id}:${o.code}:late`,
          severity: "late",
          title: `${o.label} terlambat disetor`,
          detail:
            o.arrears > 0
              ? `Tunggakan masa sebelumnya Rp ${rp(o.arrears)}. Sisa total Rp ${rp(o.outstanding)}.`
              : `Sisa Rp ${rp(o.outstanding)}, tenggat ${tgl(o.pay_deadline)}.`,
        });
      } else if (o.status === "segera") {
        notices.push({
          ...base,
          id: `${data.period}:${c.id}:${o.code}:soon`,
          severity: "soon",
          title: `${o.label} jatuh tempo ${o.days_left === 0 ? "hari ini" : `${o.days_left} hari lagi`}`,
          detail: `Setor Rp ${rp(o.outstanding)} paling lambat ${tgl(o.pay_deadline)}.`,
        });
      }
      // Lapor SPT Masa: terpisah dari setor (SPT nihil / lebih bayar tetap wajib dilapor).
      const lapor = { ...base, to: `/klien/${c.id}/pajak?tab=lapor&masa=${data.period}` };
      if (o.report_status === "terlambat") {
        notices.push({
          ...lapor,
          id: `${data.period}:${c.id}:${o.code}:report-late`,
          severity: "late",
          title: `SPT Masa ${o.label} belum dilapor`,
          detail: `Tenggat lapor ${tgl(o.report_deadline)} sudah lewat ${-o.report_days_left} hari.`,
        });
      } else if (o.report_status === "segera") {
        notices.push({
          ...lapor,
          id: `${data.period}:${c.id}:${o.code}:report-soon`,
          severity: "soon",
          title: `Lapor SPT Masa ${o.label} ${o.report_days_left === 0 ? "hari ini" : `${o.report_days_left} hari lagi`}`,
          detail: `Tenggat lapor ${tgl(o.report_deadline)}.`,
        });
      }
    }
    if (c.draft_entries > 0) {
      notices.push({
        id: `${data.period}:${c.id}:draft:${c.draft_entries}`,
        clientId: c.id,
        clientName: c.name,
        severity: "info",
        title: `${c.draft_entries} dokumen masih draft`,
        detail: "Belum masuk laporan & perhitungan pajak sampai diposting di Odoo.",
        to: `/klien/${c.id}/dokumen?status=draft`,
      });
    }
  }
  return notices.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || a.clientName.localeCompare(b.clientName));
}

// ---------------------------------------------------------------- dibaca
// Per user: di komputer bersama, status "sudah dibaca" satu staf tidak ikut ke akun staf lain.
const keyFor = (userId: number) => `layes.notifikasi.dibaca.${userId}`;
const listeners = new Set<() => void>();
const cache = new Map<number, string>();

function readRaw(userId: number) {
  if (!cache.has(userId)) cache.set(userId, localStorage.getItem(keyFor(userId)) ?? "[]");
  return cache.get(userId)!;
}

function write(userId: number, ids: string[]) {
  const raw = JSON.stringify(ids.slice(-500));
  cache.set(userId, raw);
  localStorage.setItem(keyFor(userId), raw);
  listeners.forEach((l) => l());
}

export function useReadNotices() {
  const userId = useMe().user.id;
  const raw = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => readRaw(userId),
  );
  const read = new Set<string>(JSON.parse(raw));
  const markRead = useCallback((ids: string[]) => {
    const current: string[] = JSON.parse(readRaw(userId));
    write(userId, [...new Set([...current, ...ids])]);
  }, [userId]);
  return { read, markRead };
}

// Garis tenggat masa: semua tenggat setor & lapor untuk satu masa, dikelompokkan per tanggal, dengan apa yang
// masih tertunda di tiap tanggal. Dipakai dashboard (banyak klien) dan ringkasan klien (satu klien).
import type { ClientCard, Obligation, ObligationCode } from "./api";
import { parseDate } from "./format";
import { reportOpen } from "./status";

export type Kind = "setor" | "lapor";

export interface PendingItem {
  clientId: number;
  clientName: string;
  obligation: Obligation;
  kind: Kind;
}

export interface DeadlineEvent {
  key: string;
  date: string;
  title: string;
  codes: ObligationCode[];
  pending: PendingItem[];
  /** Jumlah klien yang masih tertunda di tanggal ini. */
  clients: number;
}

export interface DeadlineLine {
  start: string;
  end: string;
  today: string;
  events: DeadlineEvent[];
  /** Kewajiban yang sudah lewat tenggat (masa ini atau tunggakan masa sebelumnya). */
  overdue: PendingItem[];
  overdueClients: number;
}

const unpaid = (o: Obligation) => o.status === "belum" || o.status === "segera" || o.status === "terlambat";

function title(kinds: Set<Kind>, codes: ObligationCode[]) {
  const verb = kinds.size === 2 ? "Setor & lapor" : kinds.has("setor") ? "Setor" : "Lapor";
  const ppn = codes.includes("ppn");
  const pph = codes.some((c) => c !== "ppn");
  return `${verb} ${ppn && pph ? "PPN & PPh" : ppn ? "PPN" : "PPh"}`;
}

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function buildDeadlineLine(clients: ClientCard[], period: string, today: string): DeadlineLine {
  const [y, m] = period.split("-").map(Number);
  const byDate = new Map<string, { kinds: Set<Kind>; codes: Set<ObligationCode>; pending: PendingItem[] }>();
  const overdue: PendingItem[] = [];
  let end = iso(new Date(y, m + 1, 0));

  for (const c of clients) {
    for (const o of c.obligations) {
      for (const kind of ["setor", "lapor"] as const) {
        const date = kind === "setor" ? o.pay_deadline : o.report_deadline;
        const slot = byDate.get(date) ?? { kinds: new Set(), codes: new Set(), pending: [] };
        slot.kinds.add(kind);
        slot.codes.add(o.code);
        const pending = kind === "setor" ? unpaid(o) : reportOpen(o.report_status);
        if (pending) slot.pending.push({ clientId: c.id, clientName: c.name, obligation: o, kind });
        byDate.set(date, slot);
        if (date > end) end = date;
      }
      if (o.status === "terlambat") overdue.push({ clientId: c.id, clientName: c.name, obligation: o, kind: "setor" });
      if (o.report_status === "terlambat") overdue.push({ clientId: c.id, clientName: c.name, obligation: o, kind: "lapor" });
    }
  }

  const events = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, s]) => {
      const codes = [...s.codes];
      return {
        key: date,
        date,
        title: title(s.kinds, codes),
        codes,
        pending: s.pending,
        clients: new Set(s.pending.map((p) => p.clientId)).size,
      };
    });
  return {
    start: iso(new Date(y, m, 1)),
    end,
    today,
    events,
    overdue,
    overdueClients: new Set(overdue.map((p) => p.clientId)).size,
  };
}

/** Posisi tanggal di garis, 0–1 (dibatasi ke rentang garis). */
export function position(line: Pick<DeadlineLine, "start" | "end">, date: string) {
  const s = parseDate(line.start).getTime();
  const e = parseDate(line.end).getTime();
  return Math.min(1, Math.max(0, (parseDate(date).getTime() - s) / (e - s)));
}

/** Hari ini menurut Odoo, diturunkan dari tenggat & sisa hari bila respons tidak membawa `today`. */
export function todayFrom(obligations: Obligation[]): string | null {
  const o = obligations[0];
  if (!o) return null;
  const d = parseDate(o.pay_deadline);
  d.setDate(d.getDate() - o.days_left);
  return iso(d);
}

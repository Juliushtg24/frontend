// Koneksi ke controller Odoo l10n_id_layes_consultant (docs/api-konsultan.md).
// Cookie session_id Odoo dikirim otomatis karena frontend & Odoo satu origin (proxy Vite / reverse proxy).

export const ODOO_DB: string = import.meta.env.VITE_ODOO_DB ?? "layes_fase1";
const API = "/layes/api/v1";

export class ApiError extends Error {
  status: number;
  odooName: string;
  constructor(status: number, message: string, odooName = "") {
    super(message);
    this.status = status;
    this.odooName = odooName;
  }
  /** Belum login atau session Odoo habis (Odoo menjawab 403 SessionExpiredException). */
  get unauthenticated() {
    return this.status === 401 || this.odooName.endsWith("SessionExpiredException");
  }
}

let onUnauthenticated: () => void = () => {};
export function setUnauthenticatedHandler(fn: () => void) {
  onUnauthenticated = fn;
}

type Params = Record<string, string | number | undefined | null>;

function query(params?: Params) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
}

async function request<T>(method: string, path: string, params?: Params, body?: unknown): Promise<T> {
  const res = await fetch(API + path + (method === "GET" ? query(params) : ""), {
    method,
    credentials: "same-origin",
    // Selalu JSON, juga untuk DELETE: controller menolak tulis tanpa Content-Type ini (pengganti token CSRF).
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
  });
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) {
    const message = (data && (data.message || data.arguments?.[0])) || `Permintaan gagal (${res.status})`;
    const err = new ApiError(res.status, String(message), data?.name ?? "");
    if (err.unauthenticated) onUnauthenticated();
    throw err;
  }
  return data as T;
}

function safeJson(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 200) };
  }
}

async function jsonRpc<T>(path: string, params: Record<string, unknown>): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", method: "call", params }),
  });
  const data = await res.json();
  if (data.error) throw new ApiError(res.status, data.error.data?.message || data.error.message);
  return data.result as T;
}

// ---------------------------------------------------------------- sesi
export const login = (login: string, password: string) =>
  jsonRpc("/web/session/authenticate", { db: ODOO_DB, login, password });
export const logout = () => jsonRpc("/web/session/destroy", {});

// ---------------------------------------------------------------- tipe
export type ObligationStatus = "nihil" | "lunas" | "belum" | "segera" | "terlambat";
export type ObligationCode = "ppn" | "pph21" | "pph23" | "pph4_2";
/** luar = masa sebelum "dipantau sejak" klien: lapornya tidak dicatat di aplikasi, jadi bukan terlambat. */
export type ReportStatus = "dilapor" | "belum" | "segera" | "terlambat" | "luar";

export interface Filing {
  id: number;
  period: string;
  obligation: ObligationCode;
  report_date: string;
  bpe_number: string;
  ntpn: string;
  payment_date: string | null;
  note: string;
  attachment: { id: number; name: string; mimetype: string } | null;
  user: string;
  updated: string;
}

export interface Obligation {
  code: ObligationCode;
  label: string;
  account_code: string;
  amount: number;
  outstanding: number;
  arrears: number;
  pay_deadline: string;
  report_deadline: string;
  days_left: number;
  status: ObligationStatus;
  report_days_left: number;
  report_status: ReportStatus;
  filing: Filing | null;
  output?: number;
  input?: number;
}

export interface ClientRef {
  id: number;
  name: string;
  vat: string;
}

export interface Me {
  user: { id: number; name: string; login: string };
  rights: { read: boolean; edit: boolean; manage: boolean; payroll: boolean };
  /** Asisten AI aktif di server (kunci API Anthropic atau OpenAI). */
  ai: boolean;
  /** Nama penyedia AI untuk teks privasi ("Anthropic" / "OpenAI"), null bila AI tidak aktif. */
  ai_provider: string | null;
  clients: ClientRef[];
}

export interface ClientCard extends ClientRef {
  pkp: boolean;
  kpp: string;
  currency: string;
  lock_date: string | false;
  tax_lock_date: string | false;
  /** Masa pertama (YYYY-MM-01) yang lapor SPT-nya dicatat di aplikasi. */
  filing_since: string | false;
  draft_entries: number;
  last_entry_date: string | false;
  obligations: Obligation[];
}

export interface ClientsResponse {
  period: string;
  today: string;
  clients: ClientCard[];
}

export interface MonthlyPl {
  month: string;
  label: string;
  revenue: number;
  expense: number;
  profit: number;
}

export interface ClientDetail extends ClientCard {
  period: string;
  position: { cash: number; receivable: number; payable: number };
  year: number;
  monthly: MonthlyPl[];
}

export interface PpnMonth {
  month: string;
  label: string;
  output: number;
  input: number;
  carry_in: number;
  payable: number;
  carry_out: number;
  pay_deadline: string;
  status: ObligationStatus | null;
  outstanding: number | null;
}

export interface Pph21Month {
  month: string;
  label: string;
  ledger_pph21: number;
  employees?: number;
  gross?: number;
  taxable_gross?: number;
  pph21?: number;
}

export interface TaxCreditLine {
  id: number;
  date: string;
  type: string;
  move: { id: number; name: string };
  ref: string;
  label: string;
  partner: string;
  partner_vat: string;
  amount: number;
}

export type ReportType = "neraca" | "laba_rugi" | "modal" | "arus_kas" | "rasio" | "pph_final" | "fiskal";
export type LineStyle = "header" | "category" | "detail" | "total" | "ratio";

export interface Report {
  report_type: ReportType;
  title: string;
  date_to: string;
  target_move: "posted" | "all";
  columns: { key: string; label: string; date_from: string; date_to: string }[];
  lines: {
    name: string;
    style: LineStyle;
    account: { id: number; code: string; name: string } | null;
    values: Record<string, number>;
  }[];
}

export interface AccountRef {
  id: number;
  code: string;
  name: string;
  account_type?: string;
  internal_group?: string;
}

export interface TrialBalance {
  date_from: string;
  date_to: string;
  target_move: string;
  rows: { account: AccountRef | null; name?: string; opening: number; debit: number; credit: number; closing: number }[];
  totals: { opening: number; debit: number; credit: number; closing: number };
}

export interface Ledger {
  account: AccountRef;
  date_from: string;
  date_to: string;
  lines: {
    date: string | null;
    opening: boolean;
    move: { id: number; name: string } | null;
    partner: string;
    label: string;
    debit: number;
    credit: number;
    balance: number;
  }[];
  totals: { debit: number; credit: number; closing: number };
}

export interface FiscalCorrection {
  id: number;
  year: number;
  kind: "positif" | "negatif";
  amount: number;
  name: string;
  auto: boolean;
  account: AccountRef | null;
  asset: { id: number; name: string } | null;
}

export interface FiscalCorrections {
  year: number;
  corrections: FiscalCorrection[];
  totals: { positif: number; negatif: number };
}

export type CorrectionInput = Pick<FiscalCorrection, "year" | "kind" | "amount" | "name"> & { account_id: number };

export interface FilingMonth {
  month: string;
  label: string;
  ended: boolean;
  obligations: Obligation[];
}

export interface AttachmentInput {
  name: string;
  mimetype: string;
  data: string; // base64
}

export interface FilingInput {
  period?: string;
  obligation?: ObligationCode;
  report_date?: string;
  bpe_number?: string;
  ntpn?: string;
  payment_date?: string | null;
  note?: string;
  attachment?: AttachmentInput | null;
}

/** Hasil baca bukti lapor oleh AI. `fields` hanya berisi yang terbaca dan lolos pemeriksaan server. */
export interface FilingExtract {
  fields: Partial<Pick<Filing, "report_date" | "bpe_number" | "ntpn" | "note">> & { payment_date?: string };
  warnings: string[];
  document: {
    kind: "bpe" | "bpn" | "lainnya";
    kind_label: string;
    tax_label: string | null;
    period: string | null;
    taxpayer_name: string | null;
    amount: number | null;
  };
  model: string;
  usage: AiUsage;
}

/** Pemakaian AI user hari ini; limit 0 = tanpa batas. Hanya permintaan berhasil yang dihitung. */
export interface AiUsage {
  used: number;
  limit: number;
}

export type AiFeature = "filing_extract" | "reminder_draft";
export type AiStatus = "ok" | "error" | "limited";

export interface AiLog {
  id: number;
  /** UTC "YYYY-MM-DD HH:MM:SS" */
  created: string;
  user: { id: number; name: string };
  client: { id: number; name: string };
  feature: AiFeature;
  feature_label: string;
  status: AiStatus;
  summary: string;
  provider: string | null;
  model: string | null;
  duration_ms: number;
  tokens: { input: number; output: number };
  error: string | null;
}

export interface AiLogDetail extends AiLog {
  /** filing_extract: {fields, warnings, document}; reminder_draft: {channel, subject, body, facts, warnings} */
  result: (Partial<Omit<FilingExtract, "model" | "usage">> & Partial<Omit<ReminderDraft, "contact" | "model" | "usage">>) | null;
}

export interface AiHistoryQuery {
  scope?: "mine" | "all";
  feature?: AiFeature | "";
  status?: AiStatus | "";
  client_id?: number | "";
  limit?: number;
  offset?: number;
}

export interface AiHistory {
  total: number;
  logs: AiLog[];
  usage: AiUsage;
  can_manage: boolean;
}

export type ReminderChannel = "whatsapp" | "email";

export interface ReminderDraft {
  channel: ReminderChannel;
  subject: string | null;
  body: string;
  /** Fakta dari buku besar yang boleh dipakai AI; angka di draf di luar ini muncul di `warnings`. */
  facts: { kind: "setor" | "lapor"; code: ObligationCode; status: string; text: string }[];
  warnings: string[];
  contact: { email: string | null; phone: string | null; whatsapp: string | null };
  model: string;
  usage: AiUsage;
}

export interface Note {
  id: number;
  body: string;
  pinned: boolean;
  author: { id: number; name: string };
  created: string;
  updated: string | null;
  can_edit: boolean;
}

export type AgingKind = "receivable" | "payable";
export type AgingBucket = "current" | "d30" | "d60" | "d90" | "d90plus";

export interface AgingPartner {
  partner: { id: number; name: string; vat: string | false } | null;
  buckets: Record<AgingBucket, number>;
  total: number;
  lines: {
    id: number;
    move: { id: number; name: string };
    ref: string;
    date: string;
    due_date: string;
    days_overdue: number;
    bucket: AgingBucket;
    original: number;
    residual: number;
  }[];
}

export interface Aging {
  kind: AgingKind;
  date: string;
  buckets: { key: AgingBucket; label: string }[];
  partners: AgingPartner[];
  totals: Record<AgingBucket, number>;
  total: number;
}

export type DepMethod = "linear" | "degressive";

export interface AssetRow {
  id: number;
  name: string;
  state: "running" | "closed" | "disposed";
  acquisition_date: string;
  value: number;
  disposal_date: string | null;
  account: { id: number; code: string; name: string };
  commercial: {
    method: DepMethod;
    life: number;
    salvage: number;
    opening_book: number;
    depreciation: number;
    accumulated: number;
    closing_book: number;
  };
  fiscal: {
    group: string;
    group_label: string;
    method: DepMethod;
    life: number;
    opening_book: number;
    depreciation: number;
    accumulated: number;
    closing_book: number;
    difference: number;
  } | null;
}

export interface Assets {
  year: number;
  assets: AssetRow[];
  totals: {
    value: number;
    commercial: { depreciation: number; accumulated: number; closing_book: number };
    fiscal: { depreciation: number; accumulated: number; closing_book: number; difference: number };
  };
  without_fiscal_group: number;
}

export interface A1 {
  bruto: number;
  biaya_jabatan: number;
  pension: number;
  neto: number;
  ptkp: number;
  pkp: number;
  pph21_annual: number;
  pph21_withheld: number;
  difference: number;
}

export interface PayrollEmployee {
  employee: { id: number; name: string; nik: string | null };
  ptkp_status: string;
  months_count: number;
  first_month: number;
  last_month: number;
  final: boolean;
  months: Record<string, { gross: number; taxable_gross: number; ter_rate: number; pph21: number; final: boolean }>;
  a1: A1;
}

export interface Payroll {
  year: number;
  employees: PayrollEmployee[];
  last_month: number | null;
  totals: Omit<A1, "ptkp">;
}

export type MoveType = "out_invoice" | "out_refund" | "in_invoice" | "in_refund" | "entry" | "out_receipt" | "in_receipt";

export interface DocumentRow {
  id: number;
  name: string;
  date: string;
  move_type: MoveType;
  type_label: string;
  journal: string;
  partner: string;
  ref: string;
  state: "draft" | "posted";
  payment_state: string | null;
  due_date: string | null;
  amount: number;
  residual: number | null;
  url: string;
}

export interface Documents {
  total: number;
  limit: number;
  offset: number;
  counts: { draft: number; posted: number };
  documents: DocumentRow[];
}

export interface DocumentQuery {
  state?: "draft" | "posted" | "all";
  type?: string;
  q?: string;
  limit?: number;
  offset?: number;
}

// ---------------------------------------------------------------- endpoint
const c = (id: number) => `/clients/${id}`;

export const api = {
  me: () => request<Me>("GET", "/me"),
  clients: (period?: string) => request<ClientsResponse>("GET", "/clients", { period }),
  client: (id: number, period?: string, year?: number) => request<ClientDetail>("GET", c(id), { period, year }),
  ppn: (id: number, year: number) => request<{ year: number; months: PpnMonth[] }>("GET", `${c(id)}/tax/ppn`, { year }),
  pph21: (id: number, year: number) =>
    request<{ year: number; payroll_access: boolean; months: Pph21Month[] }>("GET", `${c(id)}/tax/pph21`, { year }),
  credits: (id: number, year: number) =>
    request<{ year: number; lines: TaxCreditLine[]; totals: Record<string, number> }>("GET", `${c(id)}/tax/credits`, {
      year,
    }),
  report: (id: number, type: ReportType, dateTo: string, targetMove: string) =>
    request<Report>("GET", `${c(id)}/reports/${type}`, { date_to: dateTo, target_move: targetMove }),
  reportExportUrl: (id: number, type: ReportType, format: "pdf" | "xlsx", dateTo: string, targetMove: string) =>
    `${API}${c(id)}/reports/${type}/export${query({ format, date_to: dateTo, target_move: targetMove })}`,
  trialBalance: (id: number, dateFrom: string, dateTo: string, targetMove: string) =>
    request<TrialBalance>("GET", `${c(id)}/trial-balance`, { date_from: dateFrom, date_to: dateTo, target_move: targetMove }),
  ledger: (id: number, accountId: number, dateFrom: string, dateTo: string, targetMove: string) =>
    request<Ledger>("GET", `${c(id)}/ledger`, {
      account_id: accountId,
      date_from: dateFrom,
      date_to: dateTo,
      target_move: targetMove,
    }),
  accounts: (id: number, internalGroup?: string) =>
    request<{ accounts: AccountRef[] }>("GET", `${c(id)}/accounts`, { internal_group: internalGroup }),
  corrections: (id: number, year: number) => request<FiscalCorrections>("GET", `${c(id)}/fiscal-corrections`, { year }),
  createCorrection: (id: number, body: CorrectionInput) =>
    request<FiscalCorrection>("POST", `${c(id)}/fiscal-corrections`, undefined, body),
  updateCorrection: (id: number, cid: number, body: Partial<CorrectionInput>) =>
    request<FiscalCorrection>("PATCH", `${c(id)}/fiscal-corrections/${cid}`, undefined, body),
  deleteCorrection: (id: number, cid: number) =>
    request<{ id: number; deleted: boolean }>("DELETE", `${c(id)}/fiscal-corrections/${cid}`),
  generateCorrections: (id: number, year: number) =>
    request<FiscalCorrections>("POST", `${c(id)}/fiscal-corrections/generate`, undefined, { year }),

  filings: (id: number, year: number) =>
    request<{ year: number; today: string; months: FilingMonth[] }>("GET", `${c(id)}/filings`, { year }),
  createFiling: (id: number, body: FilingInput) => request<Filing>("POST", `${c(id)}/filings`, undefined, body),
  updateFiling: (id: number, fid: number, body: FilingInput) =>
    request<Filing>("PATCH", `${c(id)}/filings/${fid}`, undefined, body),
  deleteFiling: (id: number, fid: number) => request<{ id: number; deleted: boolean }>("DELETE", `${c(id)}/filings/${fid}`),
  filingAttachmentUrl: (id: number, fid: number) => `${API}${c(id)}/filings/${fid}/attachment`,

  notes: (id: number) => request<{ notes: Note[] }>("GET", `${c(id)}/notes`),
  createNote: (id: number, body: { body: string; pinned?: boolean }) => request<Note>("POST", `${c(id)}/notes`, undefined, body),
  updateNote: (id: number, nid: number, body: { body?: string; pinned?: boolean }) =>
    request<Note>("PATCH", `${c(id)}/notes/${nid}`, undefined, body),
  deleteNote: (id: number, nid: number) => request<{ id: number; deleted: boolean }>("DELETE", `${c(id)}/notes/${nid}`),

  setLockDates: (id: number, body: { fiscalyear_lock_date?: string | null; tax_lock_date?: string | null }) =>
    request<{ lock_date: string | false; tax_lock_date: string | false }>("PATCH", `${c(id)}/lock-dates`, undefined, body),
  setFilingSince: (id: number, since: string | null) =>
    request<{ filing_since: string | false }>("PATCH", `${c(id)}/filing-since`, undefined, { since }),

  aging: (id: number, kind: AgingKind, date: string) => request<Aging>("GET", `${c(id)}/aging`, { kind, date }),
  agingExportUrl: (id: number, kind: AgingKind, date: string) => `${API}${c(id)}/aging/export${query({ kind, date })}`,
  assets: (id: number, year: number) => request<Assets>("GET", `${c(id)}/assets`, { year }),
  assetsExportUrl: (id: number, year: number) => `${API}${c(id)}/assets/export${query({ year })}`,
  payroll: (id: number, year: number) => request<Payroll>("GET", `${c(id)}/payroll`, { year }),
  payrollExportUrl: (id: number, year: number) => `${API}${c(id)}/payroll/export${query({ year })}`,
  documents: (id: number, q: DocumentQuery) => request<Documents>("GET", `${c(id)}/documents`, { ...q }),

  // Asisten AI: hanya mengusulkan, tidak menyimpan apa pun.
  extractFiling: (id: number, body: { period: string; obligation: ObligationCode; attachment: AttachmentInput }) =>
    request<FilingExtract>("POST", `${c(id)}/ai/filing-extract`, undefined, body),
  reminderDraft: (id: number, body: { period: string; channel: ReminderChannel; instructions?: string }) =>
    request<ReminderDraft>("POST", `${c(id)}/ai/reminder-draft`, undefined, body),
  aiHistory: (q: AiHistoryQuery) => request<AiHistory>("GET", "/ai/history", { ...q }),
  aiLog: (id: number) => request<AiLogDetail>("GET", `/ai/history/${id}`),
  setAiLimit: (dailyLimit: number) =>
    request<{ daily_limit: number }>("PATCH", "/ai/settings", undefined, { daily_limit: dailyLimit }),
};

/** File -> lampiran base64 untuk body JSON (controller menerima PDF/PNG/JPG maks. 10 MB). */
export function readAttachment(file: File): Promise<AttachmentInput> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      resolve({ name: file.name, mimetype: file.type, data: url.slice(url.indexOf(",") + 1) });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

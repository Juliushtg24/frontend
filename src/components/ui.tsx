import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router";
import type { ObligationStatus, ReportStatus } from "../lib/api";
import { ApiError } from "../lib/api";
import { REPORT_STATUS, STATUS } from "../lib/status";
import { IconAlert, IconCheck, IconCircle, IconClock, IconFile, IconFileCheck, IconMinus, IconRefresh, IconX } from "./icons";

// ---------------------------------------------------------------- status
const TONE: Record<string, string> = {
  ok: "bg-[var(--ok-bg)] text-[var(--ok-ink)]",
  soon: "bg-[var(--soon-bg)] text-[var(--soon-ink)]",
  late: "bg-[var(--late-bg)] text-[var(--late-ink)]",
  open: "bg-[var(--open-bg)] text-[var(--open-ink)]",
  none: "bg-[var(--none-bg)] text-[var(--none-ink)]",
};
const ICON: Record<ObligationStatus, typeof IconCheck> = {
  lunas: IconCheck,
  segera: IconClock,
  terlambat: IconAlert,
  belum: IconCircle,
  nihil: IconMinus,
};

/** Status selalu ikon + label (tidak bergantung warna saja). */
export function StatusBadge({ status, size = "md" }: { status: ObligationStatus; size?: "sm" | "md" }) {
  const meta = STATUS[status];
  const Icon = ICON[status];
  return (
    <span
      title={meta.hint}
      className={`inline-flex items-center gap-1 rounded-full font-bold whitespace-nowrap ${TONE[meta.tone]} ${
        size === "sm" ? "px-2 py-0.5 text-2xs" : "px-2.5 py-1 text-xs"
      }`}
    >
      <Icon width={size === "sm" ? 12 : 14} height={size === "sm" ? 12 : 14} strokeWidth={2.5} />
      {size === "sm" ? meta.short : meta.label}
    </span>
  );
}

/** Status lapor SPT: ikon dokumen + label, gaya garis tepi agar beda dari badge status setor di sebelahnya. */
export function ReportBadge({ status, size = "md" }: { status: ReportStatus; size?: "sm" | "md" }) {
  const meta = REPORT_STATUS[status];
  const Icon = status === "dilapor" ? IconFileCheck : status === "terlambat" ? IconAlert : status === "segera" ? IconClock : status === "luar" ? IconMinus : IconFile;
  const ink = { ok: "var(--ok-ink)", late: "var(--late-ink)", soon: "var(--soon-ink)", none: "var(--none-ink)" }[meta.tone];
  return (
    <span
      title={meta.hint}
      style={{ color: ink, borderColor: "currentColor" }}
      className={`inline-flex items-center gap-1 rounded-full border font-bold whitespace-nowrap ${
        size === "sm" ? "px-1.5 py-px text-2xs" : "px-2.5 py-0.5 text-xs"
      }`}
    >
      <Icon width={size === "sm" ? 12 : 14} height={size === "sm" ? 12 : 14} strokeWidth={2.5} />
      {size === "sm" ? meta.short : meta.label}
    </span>
  );
}

/** Status ringkas (sidebar): bentuk ikon sama dengan badge, jadi tidak bergantung warna saja (WCAG 1.4.1). */
export function StatusDot({ status }: { status: ObligationStatus }) {
  const dot = { ok: "--ok-dot", soon: "--soon-dot", late: "--late-dot", open: "--open-dot", none: "--none-dot" }[
    STATUS[status].tone
  ];
  const Icon = ICON[status];
  return (
    <span title={STATUS[status].label} className="inline-grid size-3.5 flex-none place-items-center" style={{ color: `var(${dot})` }}>
      <Icon width={13} height={13} strokeWidth={3} aria-hidden />
      <span className="sr-only">{STATUS[status].label}</span>
    </span>
  );
}

export function Pill({ children, tone = "tint" }: { children: ReactNode; tone?: "tint" | "accent" | "line" }) {
  const cls = {
    tint: "bg-tint text-navy dark:text-ink",
    accent: "bg-accent-soft text-accent-ink",
    line: "border border-line text-muted",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-bold ${cls}`}>{children}</span>;
}

// ---------------------------------------------------------------- layout
/** Kartu: judul + aksi di header, `toolbar` = baris parameter (tanggal, status, filter) di bawahnya. */
export function Card({ title, action, toolbar, children, className = "", pad = true }: {
  title?: ReactNode;
  action?: ReactNode;
  toolbar?: ReactNode;
  children: ReactNode;
  className?: string;
  pad?: boolean;
}) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          {typeof title === "string" ? <h2 className="text-base font-bold">{title}</h2> : title}
          {action}
        </header>
      )}
      {toolbar && <div className="flex min-h-[52px] flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-2.5">{toolbar}</div>}
      <div className={pad ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export interface FigureItem {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  /** Nada status: ikon + warna label (tidak pernah warna saja). */
  tone?: "late" | "soon" | "ok";
  /** Tautan relatif ke layar rincian angka ini. */
  to?: string;
}

const FIGURE_TONE = {
  late: { Icon: IconAlert, cls: "text-[var(--late-ink)]" },
  soon: { Icon: IconClock, cls: "text-[var(--soon-ink)]" },
  ok: { Icon: IconCheck, cls: "text-[var(--ok-ink)]" },
};

/**
 * Deretan angka ringkas dalam satu permukaan, dipisah garis tipis (bukan kartu-kartu terpisah). `heading` = kolom
 * judul di kiri; `inset` = tanpa bingkai kartu, untuk dipakai di dalam kartu lain.
 */
export function Figures({ items, heading, inset = false, label }: { items: FigureItem[]; heading?: ReactNode; inset?: boolean; label?: string }) {
  return (
    <section
      aria-label={label}
      className={`grid items-stretch divide-x divide-line ${inset ? "border-b border-line" : "card"}`}
      style={{ gridTemplateColumns: `${heading ? "auto " : ""}repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {heading && <div className="flex flex-col justify-center px-5 py-4">{heading}</div>}
      {items.map((f, i) => {
        const tone = f.tone && FIGURE_TONE[f.tone];
        const body = (
          <>
            <span className={`flex items-center gap-1.5 text-xs ${tone ? `font-semibold ${tone.cls}` : "text-muted"}`}>
              {tone && <tone.Icon width={13} height={13} strokeWidth={2.5} aria-hidden />}
              {f.label}
            </span>
            <span className="num mt-0.5 block font-display text-lg font-bold">{f.value}</span>
            {f.sub && <span className="num block text-xs text-muted">{f.sub}</span>}
          </>
        );
        return f.to ? (
          <Link key={i} to={f.to} className="block px-5 py-3.5 transition-colors hover:bg-surface">{body}</Link>
        ) : (
          <div key={i} className="px-5 py-3.5">{body}</div>
        );
      })}
    </section>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-xl bg-surface p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className="cursor-pointer rounded-[9px] px-3 py-1.5 text-xs text-muted transition-colors hover:text-ink aria-pressed:bg-card aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:shadow-[0_1px_3px_rgb(0_0_0/0.12)]"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- state
export function Loading({ label = "Memuat data dari Odoo…", rows = 4 }: { label?: string; rows?: number }) {
  return (
    <div role="status" aria-label={label} className="space-y-2.5 p-5">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-9 animate-pulse rounded-lg bg-surface" style={{ opacity: 1 - i * 0.15 }} />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof ApiError ? error.message : "Tidak bisa terhubung ke server Odoo.";
  const forbidden = error instanceof ApiError && error.status === 403;
  return (
    <div role="alert" className="flex items-start gap-3 rounded-card border border-line bg-[var(--late-bg)] p-4 text-sm">
      <IconAlert className="mt-0.5 flex-none text-[var(--late-ink)]" />
      <div className="flex-1">
        <p className="font-bold text-[var(--late-ink)]">{forbidden ? "Akses ditolak" : "Data gagal dimuat"}</p>
        <p className="mt-0.5 whitespace-pre-line text-ink">{message}</p>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn btn-line btn-sm">
          <IconRefresh /> Coba lagi
        </button>
      )}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-10 text-center">
      <p className="font-bold">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- overlay
/** Modal (center) atau drawer (kanan). Escape & klik latar menutup; fokus masuk ke panel. */
export function Overlay({ open, onClose, title, children, variant = "modal", footer }: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  variant?: "modal" | "drawer";
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // onClose sering fungsi baru tiap render induk; lewat ref supaya effect (dan fokus awal) hanya jalan saat dibuka.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close.current();
      if (e.key !== "Tab" || !ref.current) return;
      // Kurung fokus di dalam panel (aria-modal): Tab dari elemen terakhir kembali ke yang pertama, dan sebaliknya.
      const focusable = [...ref.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )].filter((el) => el.offsetParent !== null);
      if (!focusable.length) return e.preventDefault();
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const inside = ref.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside || document.activeElement === ref.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [open]);
  if (!open) return null;
  const drawer = variant === "drawer";
  return (
    <div className="fixed inset-0 z-50 flex" onMouseDown={(e) => e.target === e.currentTarget && onClose()} style={{ background: "rgb(3 15 30 / 0.45)" }}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        className={`rv flex flex-col bg-card shadow-[0_24px_60px_rgb(3_15_30/0.35)] outline-none ${
          drawer ? "ml-auto h-full w-[min(920px,92vw)]" : "m-auto max-h-[90vh] w-[min(560px,92vw)] rounded-panel"
        }`}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div className="min-w-0">{typeof title === "string" ? <h2 className="text-lg font-extrabold">{title}</h2> : title}</div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="btn btn-line btn-sm w-8 px-0">
            <IconX />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-line px-6 py-3.5">{footer}</footer>}
      </div>
    </div>
  );
}

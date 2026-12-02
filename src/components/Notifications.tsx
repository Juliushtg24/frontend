import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { ClientsResponse } from "../lib/api";
import { buildNotices, useReadNotices, type Notice, type Severity } from "../lib/notifications";
import { IconAlert, IconBell, IconClock, IconInfo } from "./icons";

const SEV: Record<Severity, { icon: typeof IconAlert; cls: string; label: string }> = {
  late: { icon: IconAlert, cls: "bg-[var(--late-bg)] text-[var(--late-ink)]", label: "Terlambat" },
  soon: { icon: IconClock, cls: "bg-[var(--soon-bg)] text-[var(--soon-ink)]", label: "Segera" },
  info: { icon: IconInfo, cls: "bg-[var(--open-bg)] text-[var(--open-ink)]", label: "Info" },
};

export function NoticeList({ notices, read, onOpen, compact = false }: {
  notices: Notice[];
  read: Set<string>;
  onOpen?: (n: Notice) => void;
  compact?: boolean;
}) {
  if (!notices.length) {
    return (
      <p className="px-5 py-8 text-center text-sm text-muted">
        Tidak ada yang perlu ditindaklanjuti untuk masa ini.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line">
      {notices.map((n) => {
        const s = SEV[n.severity];
        const unread = !read.has(n.id);
        return (
          <li key={n.id}>
            <Link
              to={n.to}
              onClick={() => onOpen?.(n)}
              className={`flex gap-3 px-5 transition-colors hover:bg-surface ${compact ? "py-3" : "py-3.5"}`}
            >
              <span className={`mt-0.5 grid size-8 flex-none place-items-center rounded-full ${s.cls}`} title={s.label}>
                <s.icon width={16} height={16} strokeWidth={2.4} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-2xs text-muted">
                  <span className="truncate">{n.clientName}</span>
                  {unread && <span className="size-1.5 flex-none rounded-full bg-accent" aria-label="belum dibaca" />}
                </span>
                <span className={`block text-sm leading-snug ${unread ? "font-bold" : "font-semibold"}`}>{n.title}</span>
                <span className="block text-xs leading-snug text-muted">{n.detail}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Lonceng di topbar: jumlah notifikasi belum dibaca + panel daftar. */
export function NotificationBell({ data }: { data: ClientsResponse | undefined }) {
  const [open, setOpen] = useState(false);
  const { read, markRead } = useReadNotices();
  const notices = data ? buildNotices(data) : [];
  const unread = notices.filter((n) => !read.has(n.id)).length;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Notifikasi, ${unread} belum dibaca`}
        className="btn btn-line btn-sm relative w-10 px-0"
      >
        <IconBell />
        {unread > 0 && (
          <span className="num absolute -top-1.5 -right-1.5 grid min-w-5 place-items-center rounded-full bg-[var(--late-dot)] px-1 text-2xs leading-5 font-bold text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="rv absolute right-0 z-40 mt-2 w-[400px] overflow-hidden rounded-card border border-line bg-card shadow-[0_18px_50px_rgb(3_15_30/0.22)]">
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <p className="text-sm font-extrabold">Notifikasi</p>
            {unread > 0 && (
              <button type="button" onClick={() => markRead(notices.map((n) => n.id))} className="cursor-pointer text-xs font-bold text-accent-ink hover:underline">
                Tandai semua dibaca
              </button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-auto">
            <NoticeList
              notices={notices}
              read={read}
              compact
              onOpen={(n) => {
                markRead([n.id]);
                setOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { position, type DeadlineEvent, type DeadlineLine, type PendingItem } from "../lib/deadlines";
import { parseDate, relDays, tgl } from "../lib/format";
import { IconAlert, IconCheck } from "./icons";

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
/** Lebar satu label tenggat; bila dua tenggat lebih dekat dari ini, label pindah ke baris rata di bawah rel. */
const LABEL_W = 150;

const days = (from: string, to: string) => Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86_400_000);
/** "PPh 21, PPh 23, PPh 4(2)" → "PPh 21, 23, 4(2)" supaya muat satu baris. */
function labels(items: PendingItem[]) {
  const names = [...new Set(items.map((p) => p.obligation.label))];
  const pph = names.filter((n) => n.startsWith("PPh "));
  const rest = names.filter((n) => !n.startsWith("PPh "));
  return [...rest, ...(pph.length ? [`PPh ${pph.map((n) => n.slice(4)).join(", ")}`] : [])].join(", ");
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * Garis tenggat satu masa: hari ini, tiap tanggal tenggat setor/lapor dan apa yang masih tertunda di sana.
 * `scope="clients"`: hitungan klien + bisa diklik untuk menyaring. `scope="client"`: nama pajak yang tertunda.
 */
export function DeadlineTimeline({ line, scope, active = null, onSelect }: {
  line: DeadlineLine;
  scope: "clients" | "client";
  active?: string | null;
  onSelect?: (key: string | null) => void;
}) {
  const [trackRef, trackW] = useWidth<HTMLDivElement>();
  const start = parseDate(line.start);
  const beforeStart = line.today < line.start;
  const todayX = position(line, line.today);
  const xs = line.events.map((e) => position(line, e.date));
  const gaps = xs.slice(1).map((x, i) => (x - xs[i]) * trackW);
  // Label tenggat terlalu rapat untuk diletakkan tepat di tanggalnya: rel hanya titik, label di baris rata.
  const stacked = trackW > 0 && gaps.some((g) => g < LABEL_W);
  const nearEvent = xs.some((x) => Math.abs(x - todayX) < 0.08);
  const toggle = (key: string) => onSelect?.(active === key ? null : key);
  const at = (x: number) => `calc(8px + (100% - 16px) * ${x})`;
  const railTop = stacked ? 26 : 58;

  return (
    <section aria-labelledby="garis-tenggat" className="rounded-panel border border-line bg-card px-7 pt-5 pb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="garis-tenggat" className="text-base font-bold">
          Tenggat {BULAN[start.getMonth()]} {start.getFullYear()}
        </h2>
        <p className="text-2xs text-muted">
          Tenggat di akhir pekan atau hari libur sudah digeser ke hari kerja berikutnya (PMK 81/2024).
        </p>
      </div>

      <div className="mt-5 grid grid-cols-[176px_minmax(0,1fr)] gap-8">
        <Overdue line={line} scope={scope} pressed={active === "lewat"} onClick={onSelect && (() => toggle("lewat"))} />

        <div>
          <div ref={trackRef} className="relative px-2" style={{ height: stacked ? 52 : 136 }}>
            {/* rel: dasar, lalu bagian yang sudah lewat terisi sampai hari ini */}
            <div className="absolute inset-x-2 h-1 rounded-full bg-line" style={{ top: railTop }} />
            {!beforeStart && (
              <div
                aria-hidden
                className="timeline-elapsed absolute left-2 h-1 rounded-full bg-navy dark:bg-accent"
                style={{ top: railTop, width: `calc((100% - 16px) * ${todayX})` }}
              />
            )}
            {todayX >= 0.08 && (
              <span className="absolute left-2 text-2xs text-muted" style={{ top: railTop + 12 }}>1 {BLN[start.getMonth()]}</span>
            )}

            {beforeStart ? (
              <p className="absolute left-2 text-xs text-muted" style={{ top: railTop - 40 }}>
                Masa ini belum berakhir. Tenggat pertama {tgl(line.events[0]?.date)}.
              </p>
            ) : (
              <div className="pointer-events-none absolute -translate-x-1/2" style={{ left: at(todayX), top: railTop - 16 }}>
                <span className="block h-9 w-1 rounded-full bg-accent" />
                {(!nearEvent || stacked) && (
                  <span
                    className={`absolute top-[-20px] text-2xs font-semibold whitespace-nowrap text-accent-ink ${
                      todayX < 0.15 ? "left-0" : todayX > 0.85 ? "right-0" : "left-1/2 -translate-x-1/2"
                    }`}
                  >
                    Hari ini, {tgl(line.today)}
                  </span>
                )}
              </div>
            )}

            {line.events.map((e, i) =>
              stacked ? (
                <span key={e.key} className="absolute -translate-x-1/2" style={{ left: at(xs[i]), top: railTop - 7 }}>
                  <Mark event={e} today={line.today} />
                </span>
              ) : (
                <EventMark
                  key={e.key}
                  event={e}
                  x={xs[i]}
                  today={line.today}
                  scope={scope}
                  pressed={active === e.key}
                  onClick={onSelect && (() => toggle(e.key))}
                />
              ),
            )}
          </div>

          {stacked && (
            <div className="mt-3 grid gap-4" style={{ gridTemplateColumns: `repeat(${line.events.length}, minmax(0, 1fr))` }}>
              {line.events.map((e) => (
                <EventMark
                  key={e.key}
                  event={e}
                  today={line.today}
                  scope={scope}
                  pressed={active === e.key}
                  onClick={onSelect && (() => toggle(e.key))}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Mark({ event, today, hover = false }: { event: DeadlineEvent; today: string; hover?: boolean }) {
  const done = event.pending.length === 0;
  const late = !done && days(today, event.date) < 0;
  return (
    <span
      aria-hidden
      className={`mark grid size-[18px] place-items-center rounded-full border-[3px] transition-shadow ${
        done
          ? "border-[var(--ok-dot)] bg-[var(--ok-dot)] text-white"
          : late
            ? "border-[var(--late-dot)] bg-[var(--late-dot)] text-white"
            : "border-navy bg-card dark:border-accent"
      } ${hover ? "group-hover:ring-4 group-hover:ring-line" : ""}`}
    >
      {done && <IconCheck width={10} height={10} strokeWidth={4} />}
    </span>
  );
}

/** Satu tenggat: tanggal besar, (titik di rel bila `x` diberikan), judul dan apa yang masih tertunda. */
function EventMark({ event, x, today, scope, pressed, onClick }: {
  event: DeadlineEvent;
  x?: number;
  today: string;
  scope: "clients" | "client";
  pressed: boolean;
  onClick?: () => void;
}) {
  const d = parseDate(event.date);
  const left = days(today, event.date);
  const done = event.pending.length === 0;
  const late = !done && left < 0;
  const placed = x !== undefined;
  const edge = !placed ? "start" : x > 0.86 ? "end" : x < 0.1 ? "start" : "mid";
  const place: CSSProperties | undefined = !placed ? undefined :
    edge === "end" ? { right: `calc(8px + (100% - 16px) * ${1 - x} - 7px)` } :
    edge === "start" ? { left: `calc(8px + (100% - 16px) * ${x} - 7px)` } :
    { left: `calc(8px + (100% - 16px) * ${x})`, transform: "translateX(-50%)" };
  const align = edge === "end" ? "items-end text-right" : edge === "start" ? "items-start text-left" : "items-center text-center";
  const status = done
    ? "Selesai"
    : scope === "clients"
      ? `${event.clients} klien belum`
      : `${labels(event.pending)} belum`;
  const Tag = onClick ? "button" : "div";

  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick, "aria-pressed": pressed } : {})}
      aria-label={`${event.title}, ${tgl(event.date)}, ${status}${done ? "" : `, ${relDays(left)}`}`}
      style={place}
      className={`group flex flex-col ${align} rounded-field pb-1 ${placed ? "absolute top-0 w-[150px]" : "min-w-0"} ${
        onClick ? "cursor-pointer" : ""
      } ${pressed ? "[&_.mark]:ring-4 [&_.mark]:ring-accent/40" : ""} ${pressed && !placed ? "bg-accent-soft/60 px-2 pt-1 -mx-2 -mt-1" : ""}`}
    >
      <span className={`font-display text-[2rem] leading-none font-extrabold tracking-[-0.04em] ${done ? "text-muted" : late ? "text-[var(--late-ink)]" : "text-ink"}`}>
        {d.getDate()}
        <span className="ml-1 font-sans text-xs font-semibold tracking-normal text-muted">{BLN[d.getMonth()]}</span>
      </span>
      {placed && <span className="mt-[11px]"><Mark event={event} today={today} hover={!!onClick} /></span>}
      <span className={`${placed ? "mt-2.5" : "mt-1.5"} text-sm leading-tight font-semibold`}>{event.title}</span>
      <span className={`mt-0.5 text-xs leading-snug ${late ? "font-semibold text-[var(--late-ink)]" : "text-muted"}`}>
        {status}
        {!done && <span className="block">{relDays(left)}</span>}
      </span>
    </Tag>
  );
}

function Overdue({ line, scope, pressed, onClick }: {
  line: DeadlineLine;
  scope: "clients" | "client";
  pressed: boolean;
  onClick?: () => void;
}) {
  const none = line.overdue.length === 0;
  const Tag = onClick && !none ? "button" : "div";
  const setor = line.overdue.filter((p) => p.kind === "setor");
  const lapor = line.overdue.filter((p) => p.kind === "lapor");
  return (
    <Tag
      {...(Tag === "button" ? { type: "button" as const, onClick, "aria-pressed": pressed } : {})}
      className={`flex flex-col justify-center rounded-card px-4 py-3 text-left ${
        none ? "border border-dashed border-line text-muted" : "bg-[var(--late-bg)] text-[var(--late-ink)]"
      } ${Tag === "button" ? "cursor-pointer outline-offset-2 hover:ring-2 hover:ring-[var(--late-dot)]/40" : ""} ${
        pressed ? "ring-2 ring-[var(--late-dot)]" : ""
      }`}
    >
      {none ? (
        <>
          <span className="flex items-center gap-1.5 text-sm font-semibold"><IconCheck width={16} height={16} /> Tidak ada</span>
          <span className="mt-0.5 text-xs">yang lewat tenggat</span>
        </>
      ) : (
        <>
          <span className="flex items-center gap-1.5 text-xs font-semibold"><IconAlert width={14} height={14} /> Lewat tenggat</span>
          <span className="num mt-1 font-display text-[2rem] leading-none font-extrabold tracking-[-0.04em]">
            {scope === "clients" ? line.overdueClients : line.overdue.length}
            <span className="ml-1.5 font-sans text-xs font-semibold tracking-normal">{scope === "clients" ? "klien" : "kewajiban"}</span>
          </span>
          <span className="mt-1.5 text-xs leading-snug text-ink">
            {setor.length > 0 && <span className="block">Setor {labels(setor)}</span>}
            {lapor.length > 0 && <span className="block">Lapor {labels(lapor)}</span>}
          </span>
        </>
      )}
    </Tag>
  );
}

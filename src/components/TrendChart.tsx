import { useState } from "react";
import type { MonthlyPl } from "../lib/api";
import { rp, rpShort } from "../lib/format";

// Batang berpasangan pendapatan vs biaya per bulan: satu sumbu Rupiah, legenda + label langsung, tooltip per bulan,
// dan tampilan tabel. Warna seri dari --series-1/2 (lolos validator dataviz untuk terang & gelap).
const SERIES = [
  { key: "revenue" as const, label: "Pendapatan usaha", color: "var(--series-1)" },
  { key: "expense" as const, label: "Biaya", color: "var(--series-2)" },
];
const W = 760;
const H = 260;
const PAD = { top: 16, right: 12, bottom: 28, left: 64 };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(v));
  const n = v / exp;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * exp;
}

export function TrendChart({ data, until }: { data: MonthlyPl[]; until: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const months = data.filter((m) => m.month <= until);
  const max = niceMax(Math.max(...months.flatMap((m) => [m.revenue, m.expense]), 0));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / 12;
  const barW = Math.min(18, (slot - 10) / 2);
  const y = (v: number) => PAD.top + innerH - (Math.max(v, 0) / max) * innerH;
  const totals = SERIES.map((s) => months.reduce((sum, m) => sum + m[s.key], 0));
  const last = months.length - 1;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
        {SERIES.map((s, i) => (
          <span key={s.key} className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: s.color }} />
            <span className="text-muted">{s.label}</span>
            <b className="num">Rp {rp(totals[i], { zero: "0" })}</b>
          </span>
        ))}
        <button type="button" onClick={() => setTable((t) => !t)} className="ml-auto cursor-pointer rounded-md py-1 text-xs font-semibold text-accent-ink hover:underline">
          {table ? "Lihat grafik" : "Lihat tabel"}
        </button>
      </div>

      {table ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-right text-xs text-muted [&>th]:font-normal">
              <th className="py-2 text-left">Bulan</th>
              <th className="py-2">Pendapatan</th>
              <th className="py-2">Biaya</th>
              <th className="py-2">Laba (rugi)</th>
            </tr>
          </thead>
          <tbody className="num">
            {months.map((m) => (
              <tr key={m.month} className="border-b border-line text-right last:border-0">
                <td className="py-1.5 text-left">{m.label}</td>
                <td>{rp(m.revenue)}</td>
                <td>{rp(m.expense)}</td>
                <td className="font-semibold">{rp(m.profit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Pendapatan usaha dan biaya per bulan">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--axis)" : "var(--grid)"} strokeWidth={1} />
                <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-[var(--muted)] text-[11px]">
                  {t === 0 ? "0" : rpShort(t).replace("Rp ", "")}
                </text>
              </g>
            ))}
            {data.map((m, i) => {
              const x0 = PAD.left + i * slot + slot / 2 - barW - 1;
              const active = hover === i;
              return (
                <g key={m.month} opacity={hover === null || active ? 1 : 0.45}>
                  {i <= last &&
                    SERIES.map((s, j) => {
                      const v = m[s.key];
                      const top = y(v);
                      const h = PAD.top + innerH - top;
                      const x = x0 + j * (barW + 2);
                      // 4px ujung membulat di atas, rata di garis dasar
                      return h > 0 ? (
                        <path
                          key={s.key}
                          d={`M${x},${top + Math.min(4, h)} a4,4 0 0 1 4,-4 h${barW - 8} a4,4 0 0 1 4,4 V${PAD.top + innerH} H${x} Z`}
                          fill={s.color}
                        />
                      ) : null;
                    })}
                  <text x={PAD.left + i * slot + slot / 2} y={H - 8} textAnchor="middle" className={`text-[11px] ${active ? "fill-[var(--ink)] font-semibold" : "fill-[var(--muted)]"}`}>
                    {m.label}
                  </text>
                  {i <= last && (
                    <rect
                      x={PAD.left + i * slot}
                      y={PAD.top}
                      width={slot}
                      height={innerH + PAD.bottom}
                      fill="transparent"
                      onMouseEnter={() => setHover(i)}
                      onMouseLeave={() => setHover(null)}
                    />
                  )}
                </g>
              );
            })}
          </svg>
          {hover !== null && (
            <div
              className="pointer-events-none absolute top-2 z-10 w-52 rounded-field border border-line bg-card px-3.5 py-2.5 text-xs shadow-[0_10px_30px_rgb(3_15_30/0.18)]"
              style={{
                left: `${((PAD.left + hover * slot + slot / 2) / W) * 100}%`,
                transform: hover > 7 ? "translateX(calc(-100% - 16px))" : "translateX(16px)",
              }}
            >
              <p className="mb-1.5 font-semibold">{data[hover].label} {data[hover].month.slice(0, 4)}</p>
              {SERIES.map((s) => (
                <p key={s.key} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-muted">
                    <span className="size-2 rounded-[2px]" style={{ background: s.color }} />
                    {s.label}
                  </span>
                  <b className="num">{rp(data[hover][s.key], { zero: "0" })}</b>
                </p>
              ))}
              <p className="mt-1.5 flex justify-between gap-3 border-t border-line pt-1.5">
                <span className="text-muted">Laba (rugi)</span>
                <b className="num">{rp(data[hover].profit, { zero: "0" })}</b>
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

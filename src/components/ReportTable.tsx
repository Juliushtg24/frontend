import type { Report } from "../lib/api";
import { ratio, rp } from "../lib/format";

const ROW: Record<string, string> = {
  header: "text-2xs font-extrabold tracking-[0.08em] uppercase text-muted",
  category: "font-semibold",
  detail: "text-muted",
  total: "font-extrabold",
  ratio: "",
};
const INDENT: Record<string, string> = { header: "pl-5", category: "pl-5", detail: "pl-10", total: "pl-5", ratio: "pl-8" };
/** Lebar kolom yang dikunci di kanan (Total dan tahun lalu); cukup untuk "(1.000.000.000.000)". */
const PINNED_W = 152;
// Latar tidak tembus pandang untuk sel yang dikunci, supaya angka bulan yang tergeser tidak terlihat di bawahnya.
const TOTAL_BG = "bg-[color-mix(in_srgb,var(--tint)_55%,var(--card))]";

/**
 * Laporan dari wizard l10n_id_layes: kolom bulanan + total + tahun lalu. Keterangan dikunci di kiri, Total dan tahun
 * lalu dikunci di kanan, jadi angka setahun selalu terlihat walau bulan-bulannya digeser.
 */
export function ReportTable({ report, onAccount }: { report: Report; onAccount?: (id: number, label: string) => void }) {
  const totalIndex = report.columns.findIndex((c) => c.key === "total");
  const pinned = totalIndex >= 0 ? report.columns.slice(totalIndex).map((c) => c.key) : [];
  const pin = (key: string) => {
    const i = pinned.indexOf(key);
    if (i < 0) return null;
    return { right: (pinned.length - 1 - i) * PINNED_W, width: PINNED_W, minWidth: PINNED_W };
  };
  const edge = (key: string) => (key === pinned[0] ? "shadow-[-8px_0_12px_-10px_rgb(3_15_30/0.35)]" : "");

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 min-w-[300px] border-b border-line bg-card py-2.5 pl-5 text-left text-xs font-normal text-muted">
              Keterangan
            </th>
            {report.columns.map((c) => {
              const p = pin(c.key);
              return (
                <th
                  key={c.key}
                  style={p ?? undefined}
                  className={`border-b border-line px-3 py-2.5 text-right text-xs whitespace-nowrap ${
                    p ? `sticky z-10 ${edge(c.key)} ${c.key === "total" ? `${TOTAL_BG} font-semibold text-ink` : "bg-card font-normal text-muted"}` : "font-normal text-muted"
                  } last:pr-5`}
                >
                  {c.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="num">
          {report.lines.map((line, i) => {
            const clickable = line.account && onAccount;
            const open = () => onAccount!(line.account!.id, line.name);
            const rowBg = line.style === "header" ? "bg-surface" : "bg-card";
            const rule = line.style === "total" ? "border-t-2 border-t-line" : "";
            return (
              <tr key={i} className={`${ROW[line.style]} ${clickable ? "cursor-pointer [&:hover>td]:bg-surface" : ""}`} onClick={clickable ? open : undefined}>
                <td className={`sticky left-0 border-b border-line py-2 pr-3 ${rule} ${INDENT[line.style]} ${rowBg}`}>
                  {clickable ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        open();
                      }}
                      className="-my-0.5 cursor-pointer rounded-sm py-0.5 text-left underline decoration-line underline-offset-2 hover:decoration-current"
                      aria-label={`Buka buku besar ${line.name}`}
                    >
                      {line.name}
                    </button>
                  ) : (
                    line.name
                  )}
                </td>
                {report.columns.map((c) => {
                  const v = line.values[c.key];
                  const p = pin(c.key);
                  const bg = p ? (c.key === "total" && line.style !== "header" ? TOTAL_BG : rowBg) : line.style === "header" ? rowBg : "";
                  return (
                    <td
                      key={c.key}
                      style={p ?? undefined}
                      className={`border-b border-line px-3 py-2 text-right whitespace-nowrap last:pr-5 ${rule} ${bg} ${p ? `sticky ${edge(c.key)}` : ""}`}
                    >
                      {v === undefined ? "" : line.style === "ratio" ? ratio(v) : rp(v)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

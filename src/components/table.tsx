import { useId, type ReactNode } from "react";

/** Pilihan tahun pajak (tahun ini s.d. 3 tahun lalu). Label lewat htmlFor, bukan membungkus select (nama aksesibel
 *  tidak ikut menelan semua opsi). */
export function YearPicker({ year, onChange }: { year: number; onChange: (y: number) => void }) {
  const now = new Date().getFullYear();
  const id = useId();
  return (
    <span className="flex items-center gap-2">
      <label htmlFor={id} className="text-xs text-muted">Tahun pajak</label>
      <select id={id} value={year} onChange={(e) => onChange(Number(e.target.value))} className="field min-h-8 w-24 py-1 text-xs">
        {[now, now - 1, now - 2, now - 3].map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
    </span>
  );
}

export function Th({ children, left }: { children: ReactNode; left?: boolean }) {
  return <th className={`px-3 py-2.5 text-xs font-normal whitespace-nowrap text-muted first:pl-5 last:pr-5 ${left ? "text-left" : "text-right"}`}>{children}</th>;
}

import type { ReactNode } from "react";
import { masa } from "../lib/format";
import { usePeriod } from "../lib/session";
import { IconInfo } from "./icons";

/** Tampil saat layar memakai tahun/tanggal pilihan sendiri, bukan masa di topbar. */
export function OffPeriodNote({ what, onReset }: { what: ReactNode; onReset: () => void }) {
  const [period] = usePeriod();
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-field bg-[var(--soon-bg)] px-4 py-2 text-xs text-[var(--soon-ink)]">
      <IconInfo width={15} height={15} className="flex-none" />
      <span>
        Menampilkan {what}, bukan masa aktif <b className="font-semibold">{masa(period)}</b>.
      </span>
      <button type="button" onClick={onReset} className="cursor-pointer rounded-md py-1 font-semibold underline">
        Ikuti masa
      </button>
    </p>
  );
}

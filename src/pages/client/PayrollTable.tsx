import { useQuery } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { IconChevronDown, IconDownload } from "../../components/icons";
import { Empty, ErrorState, Loading } from "../../components/ui";
import { api, ApiError, type PayrollEmployee } from "../../lib/api";
import { rp } from "../../lib/format";
import { Th } from "../../components/table";

const BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** PPh 21 per karyawan + perhitungan 1721-A1 (Pasal 17 atas penghasilan setahun) dari slip gaji terposting. */
export function PayrollTable({ clientId, year }: { clientId: number; year: number }) {
  const q = useQuery({ queryKey: ["payroll", clientId, year], queryFn: () => api.payroll(clientId, year) });
  const [open, setOpen] = useState<number | null>(null);
  if (q.error) {
    if (q.error instanceof ApiError && q.error.status === 400) return <Empty title="Modul penggajian belum terpasang">{q.error.message}</Empty>;
    return <div className="p-5"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>;
  }
  if (q.isPending) return <Loading rows={6} />;
  const { employees, totals, last_month } = q.data;
  if (!employees.length) {
    return <Empty title={`Belum ada slip gaji terposting di ${year}`}>Rincian per karyawan muncul bila klien memakai modul penggajian Layes di Odoo.</Empty>;
  }
  const complete = employees.every((e) => e.final);

  return (
    <>
      <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
        <p className="text-xs text-muted">
          {employees.length} karyawan, slip gaji sampai <b className="font-semibold text-ink">{BLN[(last_month ?? 1) - 1]} {year}</b>.
          {!complete && " Tahun berjalan: selisih diselesaikan di slip masa terakhir (Desember atau bulan berhenti)."}
        </p>
        <a href={api.payrollExportUrl(clientId, year)} className="btn btn-line btn-sm"><IconDownload /> Rekap 1721-A1 (Excel)</a>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line">
              <Th left>Karyawan</Th><Th left>PTKP</Th><Th>Bruto</Th><Th>Pengurang</Th><Th>PKP</Th>
              <Th>PPh 21 setahun</Th><Th>Sudah dipotong</Th><Th>Kurang (lebih)</Th>
            </tr>
          </thead>
          <tbody className="num">
            {employees.map((e) => (
              <Fragment key={e.employee.id}>
                <tr className="border-b border-line text-right">
                  <td className="py-2.5 pr-3 pl-5 text-left">
                    <button type="button" onClick={() => setOpen(open === e.employee.id ? null : e.employee.id)} aria-expanded={open === e.employee.id} className="flex cursor-pointer items-start gap-1.5 text-left font-semibold hover:underline">
                      <IconChevronDown width={16} height={16} className={`mt-0.5 flex-none transition-transform ${open === e.employee.id ? "" : "-rotate-90"}`} />
                      <span>
                        {e.employee.name}
                        <span className="block text-2xs font-normal whitespace-nowrap text-muted">
                          {e.employee.nik ?? "NIK hanya untuk HR"}, {BLN[e.first_month - 1]}–{BLN[e.last_month - 1]}
                        </span>
                      </span>
                    </button>
                  </td>
                  <td className="px-3 text-left">{e.ptkp_status}</td>
                  <td className="px-3">{rp(e.a1.bruto)}</td>
                  <td className="px-3 text-muted" title={`Biaya jabatan ${rp(e.a1.biaya_jabatan)} + iuran pensiun/JHT ${rp(e.a1.pension)}`}>{rp(e.a1.biaya_jabatan + e.a1.pension)}</td>
                  <td className="px-3">{rp(e.a1.pkp)}</td>
                  <td className="px-3 font-semibold">{rp(e.a1.pph21_annual)}</td>
                  <td className="px-3">{rp(e.a1.pph21_withheld)}</td>
                  <td className="py-2.5 pr-5 pl-3 font-semibold">{rp(e.a1.difference)}</td>
                </tr>
                {open === e.employee.id && <MonthRow employee={e} />}
              </Fragment>
            ))}
          </tbody>
          <tfoot className="num">
            <tr className="border-t-2 border-line text-right font-semibold">
              <td className="py-3 pr-3 pl-5 text-left" colSpan={2}>Total {year}</td>
              <td className="px-3">{rp(totals.bruto)}</td>
              <td className="px-3">{rp(totals.biaya_jabatan + totals.pension)}</td>
              <td className="px-3">{rp(totals.pkp)}</td>
              <td className="px-3">{rp(totals.pph21_annual)}</td>
              <td className="px-3">{rp(totals.pph21_withheld)}</td>
              <td className="pr-5 pl-3">{rp(totals.difference)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="border-t border-line px-5 py-3 text-2xs text-muted">
        PKP = bruto − pengurang − PTKP. Bruto = penghasilan kena PPh 21 (termasuk premi JKK, JKM, BPJS Kesehatan dari perusahaan). Pengurang = biaya jabatan 5% (maks. Rp 500.000/bulan) + iuran pensiun/JHT pegawai; rincian di ekspor Excel.
        PKP dibulatkan ke ribuan; tarif Pasal 17 UU HPP. Negatif = lebih potong (TER Jan–Nov biasanya lebih besar dari tarif setahun).
      </p>
    </>
  );
}

function MonthRow({ employee }: { employee: PayrollEmployee }) {
  return (
    <tr className="border-b border-line bg-surface">
      <td colSpan={8} className="px-5 py-3">
        <div className="grid grid-cols-6 gap-1.5 text-2xs">
          {BLN.map((label, i) => {
            const m = employee.months[String(i + 1)];
            return (
              <div key={label} className={`rounded-lg px-2 py-1.5 ${m ? "bg-card" : "opacity-40"}`}>
                <p className="font-semibold">{label}{m?.final && <span className="ml-1 font-normal text-accent-ink">akhir</span>}</p>
                {m ? (
                  <>
                    <p className="num text-muted" title="Bruto PPh 21">{rp(m.taxable_gross)}</p>
                    <p className="num font-semibold" title="PPh 21">{rp(m.pph21, { zero: "0" })}</p>
                    <p className="num text-muted">{m.final ? "Pasal 17" : `TER ${m.ter_rate.toLocaleString("id-ID")}%`}</p>
                  </>
                ) : (
                  <p className="text-muted">–</p>
                )}
              </div>
            );
          })}
        </div>
      </td>
    </tr>
  );
}

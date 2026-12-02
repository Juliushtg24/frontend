import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { IconDownload, IconInfo } from "../../components/icons";
import { OffPeriodNote } from "../../components/PeriodNote";
import { YearPicker } from "../../components/table";
import { Card, Empty, ErrorState, Figures, Loading, Pill } from "../../components/ui";
import { api, type AssetRow, type DepMethod } from "../../lib/api";
import { rp, rpShort, tgl } from "../../lib/format";
import { usePeriod } from "../../lib/session";
import { useClientContext } from "./ClientLayout";

const METHOD: Record<DepMethod, string> = { linear: "Garis lurus", degressive: "Saldo menurun" };
const STATE: Record<AssetRow["state"], string> = { running: "Berjalan", closed: "Habis disusutkan", disposed: "Dilepas" };

/** Aset tetap: penyusutan komersial (jurnal Odoo) vs fiskal (UU PPh Pasal 11) dalam satu tahun pajak. */
export function Assets() {
  const { clientId } = useClientContext();
  const [period] = usePeriod();
  const [params, setParams] = useSearchParams();
  const year = Number(params.get("tahun") || period.slice(0, 4));
  const q = useQuery({ queryKey: ["assets", clientId, year], queryFn: () => api.assets(clientId, year) });
  const t = q.data?.totals;

  return (
    <div className="space-y-4">
      {params.has("tahun") && year !== Number(period.slice(0, 4)) && (
        <OffPeriodNote what={`tahun ${year}`} onReset={() => setParams((p) => { p.delete("tahun"); return p; }, { replace: true })} />
      )}
      <Card
        pad={false}
        title={
          <div>
            <h2 className="text-base font-bold">Aset tetap & penyusutan {year}</h2>
            <p className="text-xs text-muted">Komersial dari jurnal penyusutan Odoo, fiskal menurut kelompok harta UU PPh Pasal 11</p>
          </div>
        }
        action={
          <a href={api.assetsExportUrl(clientId, year)} className="btn btn-line btn-sm" title="Format lampiran daftar penyusutan SPT 1771">
            <IconDownload /> Lampiran penyusutan (Excel)
          </a>
        }
        toolbar={<YearPicker year={year} onChange={(y) => setParams((p) => { p.set("tahun", String(y)); return p; }, { replace: true })} />}
      >
        {q.data && t && (
          <Figures
            inset
            label={`Ringkasan aset ${year}`}
            items={[
              { label: "Harga perolehan", value: rpShort(t.value), sub: `${q.data.assets.length} aset aktif di ${year}` },
              { label: `Penyusutan komersial ${year}`, value: rpShort(t.commercial.depreciation), sub: `nilai buku akhir ${rpShort(t.commercial.closing_book)}` },
              { label: `Penyusutan fiskal ${year}`, value: rpShort(t.fiscal.depreciation), sub: `sisa buku fiskal ${rpShort(t.fiscal.closing_book)}` },
              {
                label: "Selisih, jadi koreksi fiskal",
                value: rpShort(Math.abs(t.fiscal.difference)),
                sub: t.fiscal.difference > 0 ? "koreksi positif" : t.fiscal.difference < 0 ? "koreksi negatif" : "tidak ada selisih",
                to: `../koreksi-fiskal?tahun=${year}`,
              },
            ]}
          />
        )}
        {q.data && q.data.without_fiscal_group > 0 && (
          <p className="flex items-start gap-2 border-b border-line bg-[var(--soon-bg)] px-5 py-2.5 text-xs text-[var(--soon-ink)]">
            <IconInfo width={16} height={16} className="mt-px flex-none" />
            {q.data.without_fiscal_group} aset belum punya kelompok harta fiskal, jadi belum ikut koreksi fiskal. Isi kolom "Kelompok Harta (Fiskal)" di aset tersebut di Odoo.
          </p>
        )}
        {q.error ? (
          <div className="p-5"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
        ) : q.isPending ? (
          <Loading rows={5} />
        ) : q.data.assets.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-ink">
                  <th colSpan={2} />
                  <th colSpan={2} className="border-b-2 border-line px-3 pt-2.5 pb-1 text-center font-semibold">Komersial</th>
                  <th colSpan={3} className="border-b-2 border-accent px-3 pt-2.5 pb-1 text-center font-semibold">Fiskal</th>
                  <th />
                </tr>
                <tr className="border-b border-line text-xs font-normal whitespace-nowrap text-muted [&>th]:font-normal">
                  <th className="py-2 pr-3 pl-5 text-left">Aset</th>
                  <th className="px-3 text-right">Perolehan</th>
                  <th className="px-3 text-right">Penyusutan</th>
                  <th className="px-3 text-right">Nilai buku 31/12</th>
                  <th className="px-3 text-left">Kelompok</th>
                  <th className="px-3 text-right">Penyusutan</th>
                  <th className="px-3 text-right">Sisa buku 31/12</th>
                  <th className="pr-5 pl-3 text-right">Selisih</th>
                </tr>
              </thead>
              <tbody>
                {q.data.assets.map((a) => (
                  <tr key={a.id} className="border-b border-line align-top">
                    <td className="min-w-52 py-2.5 pr-3 pl-5">
                      <span className="font-semibold">{a.name}</span>
                      <span className="mt-0.5 block text-2xs text-muted">
                        Diperoleh <span className="num">{tgl(a.acquisition_date)}</span>, akun {a.account.code} {a.account.name}
                      </span>
                      <span className="block text-2xs text-muted">Komersial: {METHOD[a.commercial.method].toLowerCase()} {a.commercial.life} tahun</span>
                      {a.state !== "running" && <span className="mt-1 inline-block"><Pill tone="line">{STATE[a.state]}{a.disposal_date && ` ${tgl(a.disposal_date)}`}</Pill></span>}
                    </td>
                    <td className="num px-3 py-2.5 text-right">{rp(a.value)}</td>
                    <td className="num px-3 py-2.5 text-right">{rp(a.commercial.depreciation)}</td>
                    <td className="num px-3 py-2.5 text-right">{rp(a.commercial.closing_book)}</td>
                    {a.fiscal ? (
                      <>
                        <td className="px-3 py-2.5 text-xs whitespace-nowrap">{a.fiscal.group_label}<span className="block text-muted">{METHOD[a.fiscal.method]}</span></td>
                        <td className="num px-3 py-2.5 text-right">{rp(a.fiscal.depreciation)}</td>
                        <td className="num px-3 py-2.5 text-right">{rp(a.fiscal.closing_book)}</td>
                        <td className="num py-2.5 pr-5 pl-3 text-right font-semibold">{rp(a.fiscal.difference)}</td>
                      </>
                    ) : (
                      <td colSpan={4} className="py-2.5 pr-5 pl-3 text-xs text-[var(--soon-ink)]">Kelompok harta fiskal belum diisi</td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot className="num">
                <tr className="border-t-2 border-line text-right font-semibold">
                  <td className="py-3 pr-3 pl-5 text-left">Total {year}</td>
                  <td className="px-3">{rp(q.data.totals.value)}</td>
                  <td className="px-3">{rp(q.data.totals.commercial.depreciation)}</td>
                  <td className="px-3">{rp(q.data.totals.commercial.closing_book)}</td>
                  <td />
                  <td className="px-3">{rp(q.data.totals.fiscal.depreciation)}</td>
                  <td className="px-3">{rp(q.data.totals.fiscal.closing_book)}</td>
                  <td className="pr-5 pl-3">{rp(q.data.totals.fiscal.difference)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <Empty title={`Tidak ada aset tetap di ${year}`}>Aset dicatat dan disusutkan di Odoo (menu Akuntansi → Aset Tetap).</Empty>
        )}
        <p className="border-t border-line px-5 py-3 text-2xs text-muted">
          Selisih = penyusutan komersial − fiskal; positif menambah laba fiskal. Selisih ini dihitung ulang sebagai koreksi otomatis di{" "}
          <Link to={`../koreksi-fiskal?tahun=${year}`} relative="path" className="font-semibold text-accent-ink hover:underline">Koreksi fiskal</Link>{" "}
          saat "Hitung otomatis" dijalankan. Fiskal: mulai bulan perolehan, tanpa nilai residu, bangunan garis lurus.
          {year === new Date().getFullYear() && " Tahun berjalan: penyusutan komersial baru s.d. jurnal yang sudah terposting, fiskal dihitung setahun penuh; selisih final setelah penyusutan Desember."}
        </p>
      </Card>
    </div>
  );
}

import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useSearchParams } from "react-router";
import { logout } from "../lib/api";
import { masa, shiftPeriod } from "../lib/format";
import { useClients } from "../lib/queries";
import { defaultPeriod, periodFromUrl, useMe, usePeriod } from "../lib/session";
import { worstStatus } from "../lib/status";
import { IconChevronLeft, IconChevronRight, IconGrid, IconLogout, IconRefresh, IconSearch, IconSpark } from "./icons";
import { NotificationBell } from "./Notifications";
import { StatusDot } from "./ui";

export function Shell() {
  const me = useMe();
  const qc = useQueryClient();
  const [period, setPeriod] = usePeriod();
  const clients = useClients(period);
  const fetching = useIsFetching() > 0;
  const [filter, setFilter] = useState("");
  const status = new Map(clients.data?.clients.map((c) => [c.id, worstStatus(c)]));
  const list = me.clients.filter((c) => c.name.toLowerCase().includes(filter.toLowerCase()));
  const latest = defaultPeriod();
  usePeriodInUrl(period, setPeriod);

  async function signOut() {
    await logout().catch(() => {});
    qc.clear();
    qc.setQueryData(["me"], null);
  }

  return (
    <div className="grid min-h-dvh grid-cols-[264px_1fr]">
      <aside className="on-navy sticky top-0 flex h-dvh flex-col bg-navy text-on-navy">
        <div className="px-6 pt-6 pb-5">
          <img src="/logo-layes-putih.png" alt="Layes Konsultan Solusindo" width={774} height={160} className="h-9 w-auto" />
        </div>
        <nav aria-label="Menu utama" className="px-3">
          <NavLink
            to="/"
            end
            className="flex items-center gap-3 rounded-field px-3 py-2.5 text-sm font-bold text-on-navy-muted transition-colors hover:bg-white/5 hover:text-on-navy aria-[current=page]:bg-white/10 aria-[current=page]:text-on-navy"
          >
            <IconGrid /> Semua klien
          </NavLink>
          {me.rights.edit && (
            <NavLink
              to="/riwayat-ai"
              className="flex items-center gap-3 rounded-field px-3 py-2.5 text-sm font-bold text-on-navy-muted transition-colors hover:bg-white/5 hover:text-on-navy aria-[current=page]:bg-white/10 aria-[current=page]:text-on-navy"
            >
              <IconSpark /> Riwayat AI
            </NavLink>
          )}
        </nav>

        <div className="mt-6 flex items-center justify-between px-6">
          <p className="text-2xs font-bold tracking-[0.12em] text-on-navy-muted uppercase">Klien ({me.clients.length})</p>
        </div>
        {me.clients.length > 6 && (
          <label className="relative mx-3 mt-2 block">
            <IconSearch className="pointer-events-none absolute top-2.5 left-3 text-on-navy-muted" width={16} height={16} />
            <span className="sr-only">Cari klien</span>
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Cari klien"
              className="w-full rounded-field border border-white/10 bg-white/5 py-2 pr-3 pl-9 text-sm text-on-navy placeholder:text-on-navy-muted focus:border-accent focus:outline-none"
            />
          </label>
        )}
        <nav aria-label="Daftar klien" className="mt-2 min-h-0 flex-1 overflow-auto px-3 pb-3">
          {list.map((c) => {
            const s = status.get(c.id);
            return (
              <NavLink
                key={c.id}
                to={{ pathname: `/klien/${c.id}`, search: `?masa=${period}` }}
                className="group flex items-center gap-2.5 rounded-field px-3 py-2 text-sm text-on-navy-muted transition-colors hover:bg-white/5 hover:text-on-navy aria-[current=page]:bg-white/10 aria-[current=page]:font-bold aria-[current=page]:text-on-navy"
              >
                {s ? <StatusDot status={s} /> : <span className="size-2 rounded-full bg-white/20" />}
                <span className="truncate">{c.name}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 border-t border-white/10 px-6 py-4">
          <span className="grid size-9 flex-none place-items-center rounded-full bg-accent font-display text-sm font-extrabold text-navy-2">
            {me.user.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold">{me.user.name}</span>
            <span className="block truncate text-2xs text-on-navy-muted">{me.user.login}</span>
          </span>
          <button type="button" onClick={signOut} aria-label="Keluar" title="Keluar" className="cursor-pointer rounded-lg p-2 text-on-navy-muted hover:bg-white/10 hover:text-on-navy">
            <IconLogout />
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/90 px-8 backdrop-blur">
          <div className="flex items-center gap-1 rounded-full border border-line bg-card p-1" role="group" aria-label="Masa pajak">
            <button type="button" onClick={() => setPeriod(shiftPeriod(period, -1))} aria-label="Masa sebelumnya" className="cursor-pointer rounded-full p-1.5 text-muted hover:bg-surface hover:text-ink">
              <IconChevronLeft width={16} height={16} />
            </button>
            <span className="px-2 text-sm">
              <span className="text-muted">Masa </span>
              <b className="num">{masa(period)}</b>
            </span>
            <button
              type="button"
              onClick={() => setPeriod(shiftPeriod(period, 1))}
              disabled={period >= latest}
              aria-label="Masa berikutnya"
              className="cursor-pointer rounded-full p-1.5 text-muted hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
            >
              <IconChevronRight width={16} height={16} />
            </button>
          </div>
          {period !== latest && (
            <button type="button" onClick={() => setPeriod(latest)} className="cursor-pointer text-xs font-bold text-accent-ink hover:underline">
              Kembali ke masa berjalan
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "me" })}
              aria-label="Muat ulang data"
              title="Muat ulang data dari Odoo"
              className="btn btn-line btn-sm w-10 px-0"
            >
              <IconRefresh className={fetching ? "animate-spin" : ""} />
            </button>
            <NotificationBell data={clients.data} />
          </div>
        </header>
        <main className="px-8 pt-7 pb-12">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/** Pilihan tahun / tanggal di tab yang dilepas saat masa diganti, supaya layar kembali mengikuti masa. */
const OVERRIDES = ["tahun", "per", "dari", "sampai"];

/**
 * `?masa=` di URL selalu sama dengan masa aktif, jadi tautan yang dibagikan membuka masa yang sama. Masa diganti di
 * topbar → URL ikut (dan pilihan tahun/tanggal manual dilepas); URL berubah dari luar (kembali/maju) → masa ikut.
 */
function usePeriodInUrl(period: string, setPeriod: (p: string) => void) {
  const [params, setParams] = useSearchParams();
  const fromUrl = periodFromUrl(`?${params}`);
  const synced = useRef(period);
  useEffect(() => {
    if (period !== synced.current) {
      synced.current = period;
      setParams((p) => {
        p.set("masa", period);
        OVERRIDES.forEach((k) => p.delete(k));
        return p;
      }, { replace: true });
    } else if (fromUrl && fromUrl !== period) {
      synced.current = fromUrl;
      setPeriod(fromUrl);
    } else if (params.get("masa") !== period) {
      setParams((p) => {
        p.set("masa", period);
        return p;
      }, { replace: true });
    }
  }, [period, fromUrl, params, setParams, setPeriod]);
}

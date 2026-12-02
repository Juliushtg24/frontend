import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, setUnauthenticatedHandler, type Me } from "./api";

// ---------------------------------------------------------------- sesi
const MeContext = createContext<Me | null>(null);

export function useMe() {
  const me = useContext(MeContext);
  if (!me) throw new Error("useMe di luar AuthGate");
  return me;
}

/** Tampilkan `login` bila belum login / session Odoo habis, selain itu `children`. */
export function AuthGate({ login, children }: { login: ReactNode; children: ReactNode }) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: api.me,
    retry: false,
    staleTime: Infinity,
  });
  useEffect(() => {
    // API lain menjawab SessionExpired -> kosongkan cache agar kembali ke halaman login.
    setUnauthenticatedHandler(() => {
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
      qc.setQueryData(["me"], null);
    });
  }, [qc]);

  if (me.isPending) {
    return (
      <div className="grid min-h-dvh place-items-center bg-navy" role="status">
        <img src="/logo-layes-putih.png" alt="Layes Konsultan" className="h-12 w-auto animate-pulse" />
      </div>
    );
  }
  if (!me.data) {
    const err = me.error;
    // Selain "belum login", tetap tampilkan halaman login dengan pesan (mis. Odoo mati).
    const message = err instanceof ApiError && !err.unauthenticated ? err.message : err && !(err instanceof ApiError) ? "Server Odoo tidak bisa dihubungi." : null;
    return <LoginMessage.Provider value={message}>{login}</LoginMessage.Provider>;
  }
  return <MeContext.Provider value={me.data}>{children}</MeContext.Provider>;
}

export const LoginMessage = createContext<string | null>(null);

// ---------------------------------------------------------------- masa pajak aktif
/** Bulan lalu: masa yang sedang disetor & dilapor (sama dengan default server). */
export function defaultPeriod(today = new Date()) {
  const d = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const PeriodContext = createContext<[string, (p: string) => void]>([defaultPeriod(), () => {}]);

const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Masa dari `?masa=` di URL (tautan yang dibagikan) bila valid dan tidak di masa depan. */
export function periodFromUrl(search = window.location.search) {
  const value = new URLSearchParams(search).get("masa");
  return value && PERIOD_RE.test(value) && value <= defaultPeriod() ? value : null;
}

export function PeriodProvider({ children }: { children: ReactNode }) {
  const state = useState(() => periodFromUrl() ?? sessionStorage.getItem("layes.masa") ?? defaultPeriod());
  const [period, setPeriod] = state;
  useEffect(() => sessionStorage.setItem("layes.masa", period), [period]);
  return <PeriodContext.Provider value={[period, setPeriod]}>{children}</PeriodContext.Provider>;
}

export const usePeriod = () => useContext(PeriodContext);

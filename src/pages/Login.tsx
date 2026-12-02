import { useQueryClient } from "@tanstack/react-query";
import { useContext, useState, type FormEvent } from "react";
import { login, ODOO_DB } from "../lib/api";
import { LoginMessage } from "../lib/session";
import { useTitle } from "../lib/title";

export function Login() {
  const qc = useQueryClient();
  const serverMessage = useContext(LoginMessage);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useTitle("Masuk");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await login(String(form.get("login")), String(form.get("password")));
      await qc.resetQueries({ queryKey: ["me"] });
    } catch (err) {
      setError(err instanceof Error && /access denied|wrong login/i.test(err.message)
        ? "Email atau kata sandi salah."
        : err instanceof Error ? err.message : "Login gagal.");
      setBusy(false);
    }
  }

  const message = error ?? serverMessage;
  return (
    <div className="grid min-h-dvh grid-cols-[1.1fr_1fr] max-md:grid-cols-1">
      <aside className="relative flex flex-col justify-between overflow-hidden bg-navy p-12 text-on-navy max-md:hidden">
        <img src="/logo-layes-putih.png" alt="Layes Konsultan Solusindo" width={774} height={160} className="h-12 w-auto self-start" />
        <div className="rv max-w-md">
          <p className="mb-3 text-xs font-bold tracking-[0.14em] text-accent uppercase">Ruang kerja konsultan</p>
          <h1 className="font-display text-[2.6rem] leading-[1.08] font-extrabold tracking-[-0.03em]">
            Semua klien, semua tenggat, satu layar.
          </h1>
          <p className="mt-4 text-on-navy-muted">
            Status PPN dan PPh tiap klien, laporan keuangan, dan koreksi fiskal, langsung dari buku besar Odoo.
          </p>
        </div>
        <p className="text-xs text-on-navy-muted">© Layes Konsultan Solusindo</p>
        <img src="/ikon-layes-putih.png" alt="" aria-hidden className="pointer-events-none absolute -right-16 -bottom-10 w-[420px] opacity-[0.06]" />
      </aside>

      <main className="flex items-center justify-center bg-card p-8">
        <form onSubmit={submit} className="rv w-full max-w-sm [animation-delay:80ms]">
          <img src="/logo-layes.png" alt="Layes Konsultan Solusindo" className="mb-8 h-10 w-auto md:hidden" />
          <h2 className="text-xl font-extrabold">Masuk</h2>
          <p className="mt-1 mb-7 text-sm text-muted">Gunakan akun Odoo Anda.</p>

          {message && (
            <p role="alert" className="mb-5 rounded-field bg-[var(--late-bg)] px-3.5 py-2.5 text-sm font-semibold text-[var(--late-ink)]">
              {message}
            </p>
          )}

          <label className="label" htmlFor="login">Email / login</label>
          <input id="login" name="login" type="text" autoComplete="username" required autoFocus className="field mb-4" />
          <label className="label" htmlFor="password">Kata sandi</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required className="field mb-6" />

          <button type="submit" disabled={busy} className="btn btn-primary w-full">
            {busy ? "Memeriksa…" : "Masuk"}
          </button>
          <p className="mt-6 text-center text-2xs text-muted">Database: {ODOO_DB}</p>
        </form>
      </main>
    </div>
  );
}

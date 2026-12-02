import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { IconCheck, IconX } from "./icons";

type Show = (message: string) => void;
const ToastContext = createContext<Show>(() => {});

/** Konfirmasi setelah aksi berhasil (simpan, hapus, tandai). Satu wilayah live untuk seluruh aplikasi. */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; message: string }[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setItems((all) => all.filter((t) => t.id !== id)), []);
  const show = useCallback<Show>(
    (message) => {
      const id = ++seq.current;
      setItems((all) => [...all.slice(-2), { id, message }]);
      setTimeout(() => dismiss(id), 5000);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed right-6 bottom-6 z-[60] flex w-[min(380px,90vw)] flex-col gap-2">
        {items.map((t) => (
          <p
            key={t.id}
            className="rv pointer-events-auto flex items-start gap-2.5 rounded-card bg-navy px-4 py-3 text-sm text-on-navy shadow-[0_14px_40px_rgb(3_15_30/0.3)]"
          >
            <IconCheck width={18} height={18} className="mt-px flex-none text-accent" />
            <span className="flex-1">{t.message}</span>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Tutup pemberitahuan" className="-m-1 grid size-7 flex-none cursor-pointer place-items-center rounded-md text-on-navy-muted hover:bg-white/10 hover:text-on-navy">
              <IconX width={14} height={14} />
            </button>
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

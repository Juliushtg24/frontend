import { useEffect } from "react";

const APP = "Layes Konsultan";

/** Judul tab browser per layar (WCAG 2.4.2): bagian paling spesifik lebih dulu, nama aplikasi terakhir. */
export function useTitle(...parts: (string | false | null | undefined)[]) {
  const title = [...parts.filter(Boolean), APP].join(" – ");
  useEffect(() => {
    document.title = title;
  }, [title]);
}

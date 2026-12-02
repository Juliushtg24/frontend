import "@fontsource/montserrat/700.css";
import "@fontsource/montserrat/800.css";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/plus-jakarta-sans/800.css";
import "./index.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { Shell } from "./components/Shell";
import { ToastProvider } from "./components/Toast";
import { ApiError } from "./lib/api";
import { AuthGate, PeriodProvider } from "./lib/session";
import { Aging } from "./pages/client/Aging";
import { Assets } from "./pages/client/Assets";
import { ClientLayout } from "./pages/client/ClientLayout";
import { Documents } from "./pages/client/Documents";
import { FiscalCorrections } from "./pages/client/FiscalCorrections";
import { Overview } from "./pages/client/Overview";
import { Reports } from "./pages/client/Reports";
import { Taxes } from "./pages/client/Taxes";
import { TrialBalance } from "./pages/client/TrialBalance";
import { AiHistory } from "./pages/AiHistory";
import { Dashboard } from "./pages/Dashboard";
import { Login } from "./pages/Login";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      // Jangan ulangi error yang pasti sama (akses ditolak, data tidak ada, aturan bisnis).
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    },
  },
});

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { index: true, element: <Dashboard /> },
      {
        path: "klien/:clientId",
        element: <ClientLayout />,
        children: [
          { index: true, element: <Overview /> },
          { path: "pajak", element: <Taxes /> },
          { path: "laporan", element: <Reports /> },
          { path: "neraca-saldo", element: <TrialBalance /> },
          { path: "umur", element: <Aging /> },
          { path: "aset", element: <Assets /> },
          { path: "dokumen", element: <Documents /> },
          { path: "koreksi-fiskal", element: <FiscalCorrections /> },
        ],
      },
      { path: "riwayat-ai", element: <AiHistory /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthGate login={<Login />}>
          <PeriodProvider>
            <RouterProvider router={router} />
          </PeriodProvider>
        </AuthGate>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);

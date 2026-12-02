import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// Odoo dan frontend harus satu origin agar cookie session_id terkirim: proxy /web & /layes ke Odoo.
// /odoo: tautan "buka di Odoo" (web client Odoo 20) memakai session yang sama.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.ODOO_URL || "http://localhost:8069";
  return {
    plugins: [react(), tailwindcss()],
    server: { port: 5173, proxy: { "/web": target, "/layes": target, "/odoo": target } },
  };
});

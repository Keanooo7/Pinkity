import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The app calls /api/... on its own origin; Vite forwards it to the server. One origin means one HTTPS
// tunnel covers the app and the API, so the phone camera works and there's no mixed-content block.
// Point it at Alistair's Mac with API_TARGET=http://10.0.0.187:8787 npm run dev
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    allowedHosts: true,
    proxy: { "/api": { target: process.env.API_TARGET ?? "http://localhost:8787", changeOrigin: true } },
  },
});

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const proxy = {
  "/api": process.env.NETGUARD_BACKEND_URL ?? "http://127.0.0.1:8000",
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy, port: 5173 },
  preview: { proxy, port: 5173, strictPort: true },
});

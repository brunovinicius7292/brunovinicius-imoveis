import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    globals: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
      // Nos testes não existe a fronteira servidor/navegador do Next.
      "server-only": path.resolve(__dirname, "node_modules/server-only/empty.js"),
    },
  },
});

import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Three pages: the capture page (/), the thank-you page (/obrigado) and the
// panel (/painel). The Worker (worker/) answers /api and /auth.
export default defineConfig({
  plugins: [react(), cloudflare()],
  environments: {
    client: {
      build: {
        rollupOptions: {
          input: {
            captura: "index.html",
            obrigado: "obrigado.html",
            painel: "painel.html",
          },
        },
      },
    },
  },
});

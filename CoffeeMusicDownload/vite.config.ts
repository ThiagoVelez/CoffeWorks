import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Configuración de Vite para CoffeeMusicDownload en el puerto 1446
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1446,
    strictPort: true,
  },
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 1500,
  },
});

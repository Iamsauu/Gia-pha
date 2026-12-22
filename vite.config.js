import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative paths, because GitHub Pages serves the site from /Gia-pha/.
// Port 8000 is the local address allowed by the Firebase browser key.
const server = { host: "127.0.0.1", port: 8000, strictPort: true };

export default defineConfig({
  base: "./",
  plugins: [react()],
  server,
  preview: server
});

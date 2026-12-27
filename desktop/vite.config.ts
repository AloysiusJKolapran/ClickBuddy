import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// The window. Its chat components come from the extension, so the two stay alike.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: "@/lib/messaging", replacement: path.resolve(import.meta.dirname, "src/messaging.ts") },
      { find: "@", replacement: path.resolve(import.meta.dirname, "../extension/src") },
    ],
    dedupe: ["react", "react-dom"],
  },
  build: { outDir: "build/ui", emptyOutDir: true, assetsInlineLimit: 0, target: "esnext" },
})

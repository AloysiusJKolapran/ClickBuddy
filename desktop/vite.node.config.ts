import { copyFileSync } from "node:fs"
import path from "node:path"
import { defineConfig } from "vite"

// Everything outside the window: the app itself.
export default defineConfig({
  publicDir: false,
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "../extension/src") } },
  build: {
    ssr: true,
    outDir: "build",
    emptyOutDir: false,
    target: "node24",
    rollupOptions: {
      input: { main: "electron/main.ts" },
      external: ["electron"],
      output: { format: "es", entryFileNames: "[name].js" },
    },
  },
  plugins: [
    {
      name: "copy-preload",
      closeBundle: () => copyFileSync("electron/preload.cjs", "build/preload.cjs"),
    },
  ],
})

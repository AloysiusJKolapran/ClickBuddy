import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { crx } from '@crxjs/vite-plugin'
import { defineConfig } from 'vite'
import manifest from './src/manifest.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), crx({ manifest })],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      // chat.html isn't referenced by any manifest field CRXJS scans (unlike
      // index.html/options.html via action/options_page) — it's only ever
      // opened imperatively via chrome.tabs.create, so it needs to be added
      // as a build input explicitly or Vite never bundles it.
      input: {
        chat: path.resolve(import.meta.dirname, 'chat.html'),
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    hmr: {
      port: 5173,
    },
  },
})

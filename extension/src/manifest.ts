import { defineManifest } from "@crxjs/vite-plugin"

export default defineManifest({
  manifest_version: 3,
  name: "ClickBuddy — AI Reading & Writing Assistant",
  short_name: "ClickBuddy",
  version: "0.1.10",
  description:
    "Highlight text anywhere to summarize, explain, or chat with ChatGPT, Claude, or Gemini.",
  action: {
    default_title: "ClickBuddy",
    default_popup: "index.html",
  },
  options_page: "options.html",
  background: {
    service_worker: "src/background/index.ts",
    type: "module",
  },
  content_scripts: [
    {
      matches: ["<all_urls>"],
      js: ["src/content/index.tsx"],
      run_at: "document_idle",
    },
  ],
  permissions: ["storage", "activeTab"],
  host_permissions: [
    "https://api.openai.com/*",
    "https://api.anthropic.com/*",
    "https://generativelanguage.googleapis.com/*",
  ],
})

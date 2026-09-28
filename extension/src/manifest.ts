import { defineManifest } from "@crxjs/vite-plugin"

export default defineManifest({
  manifest_version: 3,
  name: "ClickBuddy — AI Reading & Writing Assistant",
  short_name: "ClickBuddy",
  version: "0.1.21",
  description:
    "Highlight text anywhere to summarize, explain, or chat with ChatGPT, Claude, or Gemini.",
  icons: {
    16: "public/icons/icon-16.png",
    32: "public/icons/icon-32.png",
    48: "public/icons/icon-48.png",
    128: "public/icons/icon-128.png",
  },
  action: {
    default_title: "ClickBuddy",
    default_popup: "index.html",
    default_icon: {
      16: "public/icons/icon-16.png",
      32: "public/icons/icon-32.png",
      48: "public/icons/icon-48.png",
      128: "public/icons/icon-128.png",
    },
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
  commands: {
    "open-chat": {
      suggested_key: { default: "Ctrl+Shift+K", mac: "Command+Shift+K" },
      description: "Open ClickBuddy (uses the current selection if there is one)",
    },
  },
  // "tabs" is for the popup's chat-history list — matching a saved chat's
  // page against already-open tabs (and switching to one) needs to see
  // other tabs' URLs, which activeTab alone (only the active tab) can't do.
  permissions: ["storage", "activeTab", "tabs"],
  host_permissions: [
    "https://api.openai.com/*",
    "https://api.anthropic.com/*",
    "https://generativelanguage.googleapis.com/*",
  ],
  // The content script references these via chrome.runtime.getURL() at
  // runtime (brand.ts) rather than a static import, so CRXJS's bundle
  // analysis won't auto-detect them — declared explicitly so the host page
  // is actually allowed to load them into the shadow-root UI.
  web_accessible_resources: [
    {
      resources: ["public/icons/*.png"],
      matches: ["<all_urls>"],
    },
  ],
})

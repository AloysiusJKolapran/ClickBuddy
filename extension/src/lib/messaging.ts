import type { ApiChatMessage, ProviderId } from "@/lib/types"

export interface GenerateMessage {
  type: "generate"
  provider: ProviderId
  systemPrompt: string
  history: ApiChatMessage[]
  userPrompt: string
  /** Attached to this request only — never replayed as part of `history` on later turns. */
  image?: { mimeType: string; base64: string }
}

export interface OpenOptionsMessage {
  type: "open-options"
}

export interface OpenAskMessage {
  type: "open-ask"
  /** True for the popup/keyboard-shortcut "Read this page" entry point — the sidebar auto-extracts + summarizes the page instead of waiting on a typed question. */
  readPage?: boolean
}

export interface GetTabIdMessage {
  type: "get-tab-id"
}

export interface OpenHomeMessage {
  type: "open-home"
  /** Deep-links straight to this conversation instead of the Home page's default (most recent/new chat). */
  chatId?: string
}

export type GenerateResponse =
  | { ok: true; text: string; modelUsed: string; fellBackFrom?: string }
  | { ok: false; error: string }

/**
 * Content-script side: `chrome.runtime.openOptionsPage()` isn't part of the
 * API surface content scripts get — only extension pages (background, popup,
 * options) can call it — so route the request through the background worker.
 */
export function openOptionsPage() {
  try {
    const message: OpenOptionsMessage = { type: "open-options" }
    chrome.runtime.sendMessage(message)
  } catch {
    // Stale content script after an extension reload — nothing to recover
    // to from here; a page refresh is what reconnects it.
  }
}

/**
 * Tells a tab's content script to open the sidebar — based on whatever's
 * currently selected there, or a blank composer if nothing is. Used from
 * both the popup's "Ask ClickBuddy" button and the keyboard shortcut.
 * Silently does nothing on a tab with no content script (chrome:// pages,
 * the Web Store, etc.) since there's nothing there to open.
 */
export function sendOpenAskToTab(tabId: number, readPage = false) {
  const message: OpenAskMessage = { type: "open-ask", readPage }
  chrome.tabs.sendMessage(tabId, message, () => {
    void chrome.runtime.lastError // swallow "Receiving end does not exist"
  })
}

/** Same as `sendOpenAskToTab`, targeting whichever tab is currently active/focused. */
export function sendOpenAsk(readPage = false) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tabId = tabs[0]?.id
    if (tabId !== undefined) sendOpenAskToTab(tabId, readPage)
  })
}

/**
 * After the extension itself is reloaded (a new build), any tab that was
 * already open keeps running the *old* content script — its connection to
 * the extension is severed, and chrome.runtime.sendMessage throws
 * synchronously instead of ever reaching a response. That's unrecoverable
 * from inside this stale script (only a real page refresh gets a fresh one
 * talking to the current extension), so surface it plainly instead of
 * leaving the caller hanging forever.
 */
function describeMessagingError(raw: string | undefined): string {
  if (raw && /context invalidated/i.test(raw)) {
    return "ClickBuddy was updated in the background — refresh this page (not just the extension) to reconnect, then try again."
  }
  return raw || "Extension error"
}

/** Content-script side: opens the ClickBuddy Home page (full chat history + a normal chat) in a new tab — content scripts can't call chrome.tabs directly, so this routes through the background worker. Pass the current conversation's storage id to deep-link straight to it. */
export function openHomePage(chatId?: string) {
  try {
    const message: OpenHomeMessage = { type: "open-home", chatId }
    chrome.runtime.sendMessage(message)
  } catch {
    // Stale content script after an extension reload — a page refresh reconnects it.
  }
}

/**
 * Content-script side: content scripts have no direct way to learn their
 * own tab id — the background worker gets it for free from the message
 * sender, so ask it. Used to scope per-page chat storage per tab (see
 * page-chats.ts) so two tabs open on the same page don't overwrite each
 * other's conversation.
 */
export function getTabId(): Promise<number | undefined> {
  return new Promise((resolve) => {
    try {
      const message: GetTabIdMessage = { type: "get-tab-id" }
      chrome.runtime.sendMessage(message, (response: { tabId?: number } | undefined) => {
        if (chrome.runtime.lastError) {
          resolve(undefined)
          return
        }
        resolve(response?.tabId)
      })
    } catch {
      resolve(undefined)
    }
  })
}

/** Content-script side: ask the background service worker to call the provider's API (it holds the key). */
export function generateReply(
  params: Omit<GenerateMessage, "type">
): Promise<GenerateResponse> {
  return new Promise((resolve) => {
    try {
      const message: GenerateMessage = { type: "generate", ...params }
      chrome.runtime.sendMessage(message, (response: GenerateResponse | undefined) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: describeMessagingError(chrome.runtime.lastError.message) })
          return
        }
        resolve(response ?? { ok: false, error: "No response from background" })
      })
    } catch (err) {
      resolve({
        ok: false,
        error: describeMessagingError(err instanceof Error ? err.message : String(err)),
      })
    }
  })
}

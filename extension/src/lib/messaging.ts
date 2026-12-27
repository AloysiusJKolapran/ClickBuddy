import type { ApiChatMessage, ProviderId } from "@/lib/types"

// ---------------------------------------------------------------------------
// One-shot messages
// ---------------------------------------------------------------------------

/** Page/popup → background. */
export type BackgroundMessage =
  | { type: "open-options" }
  /** `chatId` deep-links to one conversation instead of a new chat. */
  | { type: "open-home"; chatId?: string }
  | { type: "get-tab-id" }
  /** From the popup: open ClickBuddy on whichever tab is active. */
  | { type: "open-active-tab"; readPage?: boolean }
  | { type: "open-companion" }
  /** Goes to the tab showing this page (opening one if needed) and opens its chat. */
  | { type: "reopen-page-chat"; url: string }
  /** From an iframe: its selection should be opened by the tab's top frame. */
  | { type: "frame-session"; selectionId: string; text: string; actionId: string; editable: boolean }
  /** From the top frame: insert text back into the iframe it came from. */
  | { type: "frame-insert"; frameId: number; selectionId: string; text: string }

/** Background → content script. */
export type ContentMessage =
  /** `text` is a fallback for selections the page can't see itself (e.g. the context menu in a PDF). */
  | { type: "open-ask"; readPage?: boolean; text?: string }
  /** Asks iframes to hand over their selection: the one reading `text` if
   * given, otherwise one made after `after` (the top frame's own). */
  | { type: "share-selection"; after: number; text?: string }
  | {
      type: "open-frame-session"
      frameId: number
      selectionId: string
      text: string
      actionId: string
      editable: boolean
    }
  | { type: "insert"; selectionId: string; text: string }

/** The top frame's reply to "open-ask". */
export interface OpenAskReply {
  /** When its own selection was made; 0 without one. */
  selectedAt: number
}

/** Fire-and-forget, or await for a reply. Resolves undefined instead of
 * throwing when this script was orphaned by an extension reload. */
export async function sendToBackground<T = unknown>(
  message: BackgroundMessage
): Promise<T | undefined> {
  try {
    return (await chrome.runtime.sendMessage(message)) as T
  } catch {
    return undefined
  }
}

export function openOptionsPage() {
  void sendToBackground({ type: "open-options" })
}

export function openHomePage(chatId?: string) {
  void sendToBackground({ type: "open-home", chatId })
}

/** Content scripts can't read their own tab id; the background sees it on the sender. */
export async function getTabId(): Promise<number | undefined> {
  const response = await sendToBackground<{ tabId?: number }>({ type: "get-tab-id" })
  return response?.tabId
}

// ---------------------------------------------------------------------------
// Streaming generation (a long-lived port, so text can arrive as it's written)
// ---------------------------------------------------------------------------

export const GENERATE_PORT = "clickbuddy:generate"

export interface GenerateRequest {
  provider: ProviderId
  systemPrompt: string
  history: ApiChatMessage[]
  userPrompt: string
  /** Attached to this request only — never replayed as part of `history` on later turns. */
  image?: { mimeType: string; base64: string }
}

export type GenerateEvent =
  | { type: "ping" }
  | { type: "status"; text: string }
  | { type: "delta"; text: string }
  | { type: "done"; modelUsed: string; fellBackFrom?: string; truncated: boolean }
  | { type: "error"; error: string }

function describeError(raw: string | undefined): string {
  if (raw && /context invalidated/i.test(raw)) {
    return "ClickBuddy was updated in the background — refresh this page to reconnect, then try again."
  }
  return raw || "The connection to ClickBuddy was interrupted. Please try again."
}

/**
 * Starts a reply. Provider calls run in the background worker so the API key
 * never exists in a page's context. `onEvent` always ends with exactly one
 * "done" or "error" unless the returned cancel function is called first.
 */
export function streamReply(
  request: GenerateRequest,
  onEvent: (event: GenerateEvent) => void
): () => void {
  let settled = false
  try {
    const port = chrome.runtime.connect({ name: GENERATE_PORT })
    port.onMessage.addListener((event: GenerateEvent) => {
      if (settled) return
      if (event.type === "done" || event.type === "error") {
        settled = true
        port.disconnect()
      }
      onEvent(event)
    })
    port.onDisconnect.addListener(() => {
      const reason = chrome.runtime.lastError?.message
      if (settled) return
      settled = true
      onEvent({ type: "error", error: describeError(reason) })
    })
    port.postMessage(request)
    return () => {
      if (settled) return
      settled = true
      port.disconnect()
    }
  } catch (err) {
    settled = true
    const error = describeError(err instanceof Error ? err.message : String(err))
    queueMicrotask(() => onEvent({ type: "error", error }))
    return () => {}
  }
}

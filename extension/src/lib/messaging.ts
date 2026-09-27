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

export type GenerateResponse =
  | { ok: true; text: string; modelUsed: string; fellBackFrom?: string }
  | { ok: false; error: string }

/**
 * Content-script side: `chrome.runtime.openOptionsPage()` isn't part of the
 * API surface content scripts get — only extension pages (background, popup,
 * options) can call it — so route the request through the background worker.
 */
export function openOptionsPage() {
  const message: OpenOptionsMessage = { type: "open-options" }
  chrome.runtime.sendMessage(message)
}

/** Content-script side: ask the background service worker to call the provider's API (it holds the key). */
export function generateReply(
  params: Omit<GenerateMessage, "type">
): Promise<GenerateResponse> {
  return new Promise((resolve) => {
    const message: GenerateMessage = { type: "generate", ...params }
    chrome.runtime.sendMessage(message, (response: GenerateResponse | undefined) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message ?? "Extension error" })
        return
      }
      resolve(response ?? { ok: false, error: "No response from background" })
    })
  })
}

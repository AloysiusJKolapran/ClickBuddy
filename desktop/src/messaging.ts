// The desktop's version of the extension's messaging: same shape, so the chat
// code is shared, but requests go through the app instead of a browser worker.
import type { ApiChatMessage, ProviderId } from "@/lib/types"

export interface GenerateRequest {
  /** "google" is the Gemini key; "anthropic" is Claude Code. */
  provider: ProviderId
  systemPrompt: string
  history: ApiChatMessage[]
  userPrompt: string
  /** Never set here: the desktop app only sends text. */
  image?: { mimeType: string; base64: string }
}

export type GenerateEvent =
  | { type: "ping" }
  | { type: "status"; text: string }
  | { type: "delta"; text: string }
  | { type: "done"; modelUsed: string; fellBackFrom?: string; truncated: boolean }
  | { type: "error"; error: string }

export function streamReply(
  request: GenerateRequest,
  onEvent: (event: GenerateEvent) => void
): () => void {
  return window.clickbuddy.generate(request, onEvent)
}

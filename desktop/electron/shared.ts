// What the window and the app say to each other.
import type { ChatMessage } from "@/lib/types"
import type { GenerateEvent, GenerateRequest } from "../src/messaging"

/** "google" uses the user's Gemini key; "anthropic" the Claude Code on this PC. */
export type Service = "google" | "anthropic"

export interface SavedChat {
  id: string
  title: string
  updatedAt: number
  /** The text the chat is about. */
  passage?: string
  messages: ChatMessage[]
}

export type ChatSummary = Pick<SavedChat, "id" | "title" | "updatedAt">

export interface AppStatus {
  service: Service
  /** The key itself never reaches the window. */
  hasGeminiKey: boolean
  hasClaudeCode: boolean
  /** The shortcut that was free to use, if any. */
  shortcut: string | null
}

/** What the shortcut found on the clipboard. */
export interface ClipboardText {
  /** Null when there's no text to use. */
  text: string | null
  /** A password manager marked it as secret, so it wasn't read. */
  isSecret: boolean
}

export interface ClickBuddyApi {
  getStatus(): Promise<AppStatus>
  setService(service: Service): Promise<AppStatus>
  /** Checks the key with Google before saving it. Rejects if it doesn't work. */
  saveGeminiKey(key: string): Promise<AppStatus>
  removeGeminiKey(): Promise<AppStatus>
  onClipboardText(callback: (clipboard: ClipboardText) => void): () => void
  generate(request: GenerateRequest, onEvent: (event: GenerateEvent) => void): () => void
  listChats(): Promise<ChatSummary[]>
  getChat(id: string): Promise<SavedChat | undefined>
  saveChat(chat: SavedChat): Promise<void>
  deleteChat(id: string): Promise<void>
  deleteAllChats(): Promise<void>
  hide(): void
}

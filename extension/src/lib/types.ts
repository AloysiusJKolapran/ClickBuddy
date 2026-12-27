export type ProviderId = "openai" | "anthropic" | "google"

export interface ProviderInfo {
  id: ProviderId
  label: string
  /** Shown until the user picks a specific model from the provider's live list. */
  model: string
  /** Fallback model id used only if the user hasn't picked one yet. */
  defaultModel: string
  dotClassName: string
  /** Where to generate an API key for this provider. */
  apiKeyUrl: string
  /** The provider's own web chat app — just a fresh tab there, not a continuation of this conversation (that's a separate system entirely; see chat history notes elsewhere). */
  webAppUrl: string
}

export const PROVIDERS: ProviderInfo[] = [
  {
    id: "openai",
    label: "ChatGPT",
    model: "GPT-4o",
    defaultModel: "gpt-4o",
    dotClassName: "bg-emerald-500",
    apiKeyUrl: "https://platform.openai.com/api-keys",
    webAppUrl: "https://chatgpt.com/",
  },
  {
    id: "anthropic",
    label: "Claude",
    model: "Claude Sonnet",
    defaultModel: "claude-sonnet-5-6",
    dotClassName: "bg-orange-500",
    apiKeyUrl: "https://console.anthropic.com/settings/keys",
    webAppUrl: "https://claude.ai/new",
  },
  {
    id: "google",
    label: "Gemini",
    model: "Gemini Flash",
    defaultModel: "gemini-3.8-flash",
    dotClassName: "bg-blue-500",
    apiKeyUrl: "https://aistudio.google.com/app/apikey",
    webAppUrl: "https://gemini.google.com/app",
  },
]

export interface ChatMessage {
  id: string
  role: "user" | "assistant" | "error" | "system"
  content: string
  /** The page passage this message was about, shown above it in the bubble. */
  quote?: string
  /** A small data URL thumbnail of an attached image (never the full-size original — this gets saved). */
  imageDataUrl?: string
  /** Set when this message included the full page's content, for a small "📄 <title>" label in the bubble. */
  pageContentTitle?: string
  /** True for a reply from an "insertable" quick action (see quick-actions.ts)
   * — shows an Insert button that replaces the original page selection with
   * this text. */
  insertable?: boolean
  /** The reply hit the provider's length limit. */
  truncated?: boolean
}

/** An image attached to the *current* outgoing message only — past
 * attachments aren't resent on every later turn (that would balloon token
 * cost fast), so history only ever carries text. */
export interface ImageAttachment {
  mimeType: string
  base64: string
  /** Small preview for the UI and for saved history. */
  thumbnailUrl: string
}

/** The subset of a message shape a provider API actually understands. */
export interface ApiChatMessage {
  role: "user" | "assistant"
  content: string
}

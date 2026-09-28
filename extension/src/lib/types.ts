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
    model: "Claude 3.5 Sonnet",
    defaultModel: "claude-3-5-sonnet-20241022",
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

export type QuickActionId = "summarize" | "explain" | "notes" | "ask"

export interface QuickActionInfo {
  id: QuickActionId
  label: string
  description: string
}

export const QUICK_ACTIONS: QuickActionInfo[] = [
  {
    id: "summarize",
    label: "Summarize",
    description: "Condense into key takeaways",
  },
  {
    id: "explain",
    label: "Explain",
    description: "Simplify concepts, code, or jargon",
  },
  {
    id: "notes",
    label: "Add to Notes",
    description: "Extract actionable bullet points",
  },
  {
    id: "ask",
    label: "Ask a question",
    description: "Type your own question about this",
  },
]

export interface ChatMessage {
  id: string
  role: "user" | "assistant" | "error" | "system"
  content: string
  /** A data URL, so an attached image renders as a thumbnail in the bubble. */
  imageDataUrl?: string
  /** Set when this message included the full page's content, for a small "📄 <title>" label in the bubble. */
  pageContentTitle?: string
}

/** An image attached to the *current* outgoing message only — past
 * attachments aren't resent on every later turn (that would balloon token
 * cost fast), so history only ever carries text. */
export interface ImageAttachment {
  mimeType: string
  base64: string
  dataUrl: string
}

/** The subset of a message shape a provider API actually understands. */
export interface ApiChatMessage {
  role: "user" | "assistant"
  content: string
}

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
}

export const PROVIDERS: ProviderInfo[] = [
  {
    id: "openai",
    label: "ChatGPT",
    model: "GPT-4o",
    defaultModel: "gpt-4o",
    dotClassName: "bg-emerald-500",
    apiKeyUrl: "https://platform.openai.com/api-keys",
  },
  {
    id: "anthropic",
    label: "Claude",
    model: "Claude 3.5 Sonnet",
    defaultModel: "claude-3-5-sonnet-20241022",
    dotClassName: "bg-orange-500",
    apiKeyUrl: "https://console.anthropic.com/settings/keys",
  },
  {
    id: "google",
    label: "Gemini",
    model: "Gemini Flash",
    defaultModel: "gemini-3.8-flash",
    dotClassName: "bg-blue-500",
    apiKeyUrl: "https://aistudio.google.com/app/apikey",
  },
]

export type QuickActionId = "summarize" | "explain" | "notes"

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
]

export interface ChatMessage {
  id: string
  role: "user" | "assistant" | "error" | "system"
  content: string
}

/** The subset of a message shape a provider API actually understands. */
export interface ApiChatMessage {
  role: "user" | "assistant"
  content: string
}

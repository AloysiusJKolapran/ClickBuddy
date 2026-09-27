export type ProviderId = "openai" | "anthropic" | "google"

export interface ProviderInfo {
  id: ProviderId
  label: string
  model: string
  dotClassName: string
}

export const PROVIDERS: ProviderInfo[] = [
  {
    id: "openai",
    label: "ChatGPT",
    model: "GPT-4o",
    dotClassName: "bg-emerald-500",
  },
  {
    id: "anthropic",
    label: "Claude",
    model: "Claude 3.5 Sonnet",
    dotClassName: "bg-orange-500",
  },
  {
    id: "google",
    label: "Gemini",
    model: "Gemini 1.5 Pro",
    dotClassName: "bg-blue-500",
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
  role: "user" | "assistant"
  content: string
}

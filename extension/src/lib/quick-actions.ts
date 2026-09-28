export interface PromptDef {
  id: string
  label: string
  description: string
  /** Sent as the user turn when this prompt runs. Null only for the
   * built-in "ask" action, which opens a blank, focused composer instead of
   * running a canned instruction. */
  instruction: string | null
  /** Shows an "Insert" button on the reply that replaces the original page
   * selection with the AI's text — for prompts that rewrite in place
   * (improving/fixing/drafting text), not ones that summarize or extract. */
  insertable?: boolean
  /** Built-ins ship with the extension and can be hidden but not deleted. */
  builtin: boolean
}

/** Always the last item in the menu, fixed — every other slot is
 * user-configurable (see QuickActionsConfig), but there always has to be a
 * way to just type a free-form question. */
export const ASK_ACTION: PromptDef = {
  id: "ask",
  label: "Ask a question",
  description: "Type your own question about this",
  instruction: null,
  builtin: true,
}

export const BUILTIN_PROMPTS: PromptDef[] = [
  {
    id: "summarize",
    label: "Summarize",
    description: "Condense into key takeaways",
    instruction: "Summarize the passage above into 3-5 key takeaways as a short bulleted list.",
    builtin: true,
  },
  {
    id: "explain",
    label: "Explain",
    description: "Simplify concepts, code, or jargon",
    instruction:
      "Explain the passage above in simple, plain language, as if to someone unfamiliar with the topic.",
    builtin: true,
  },
  {
    id: "improve",
    label: "Improve writing",
    description: "Rewrite for clarity and tone",
    instruction:
      "Rewrite the passage above to improve its clarity, grammar, and tone, while preserving its original meaning and intent. Reply with only the rewritten text — no preamble, no explanation.",
    insertable: true,
    builtin: true,
  },
  {
    id: "grammar",
    label: "Fix grammar & spelling",
    description: "Correct errors, keep the wording",
    instruction:
      "Fix only the grammar, spelling, and punctuation in the passage above, without otherwise changing its wording, tone, or meaning. Reply with only the corrected text — no preamble, no explanation.",
    insertable: true,
    builtin: true,
  },
  {
    id: "email",
    label: "Write an email",
    description: "Turn notes into a full draft",
    instruction:
      "Draft a polished, professional email based on the passage above (treat it as rough notes or a draft to turn into a complete email). Reply with only the email text — no preamble, no explanation.",
    insertable: true,
    builtin: true,
  },
  {
    id: "notes",
    label: "Add to Notes",
    description: "Extract actionable bullet points",
    instruction:
      "Extract the passage above into a short list of actionable bullet points suitable for saving as notes.",
    builtin: true,
  },
  ASK_ACTION,
]

export interface QuickActionsConfig {
  /** Ordered ids for the top (up to 3) configurable menu slots — "ask" is
   * always appended as a fixed 4th and never stored here. */
  visibleIds: string[]
  customPrompts: PromptDef[]
}

const MAX_VISIBLE = 3

export const DEFAULT_QUICK_ACTIONS_CONFIG: QuickActionsConfig = {
  visibleIds: ["summarize", "explain", "improve"],
  customPrompts: [],
}

const STORAGE_KEY = "clickbuddy:quickActions"

export function getQuickActionsConfig(): Promise<QuickActionsConfig> {
  return new Promise((resolve) => {
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      resolve({
        ...DEFAULT_QUICK_ACTIONS_CONFIG,
        ...(result[STORAGE_KEY] as Partial<QuickActionsConfig> | undefined),
      })
    })
  })
}

export async function setQuickActionsConfig(
  partial: Partial<QuickActionsConfig>
): Promise<QuickActionsConfig> {
  const current = await getQuickActionsConfig()
  const next = { ...current, ...partial }
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: next }, () => resolve(next))
  })
}

export function onQuickActionsConfigChanged(
  callback: (config: QuickActionsConfig) => void
): () => void {
  function listener(changes: Record<string, chrome.storage.StorageChange>, area: string) {
    if (area !== "local" || !changes[STORAGE_KEY]) return
    callback({
      ...DEFAULT_QUICK_ACTIONS_CONFIG,
      ...(changes[STORAGE_KEY].newValue as Partial<QuickActionsConfig>),
    })
  }
  chrome.storage.onChanged.addListener(listener)
  return () => chrome.storage.onChanged.removeListener(listener)
}

/** Every prompt that can be added to the menu — the built-in library plus
 * whatever custom ones the user has written (excludes "ask", which isn't a
 * pickable library entry, just always-present). */
export function getLibrary(config: QuickActionsConfig): PromptDef[] {
  return [...BUILTIN_PROMPTS.filter((p) => p.id !== "ask"), ...config.customPrompts]
}

/** The actual dropdown contents: up to 3 configured prompts, in order, plus
 * the fixed "Ask a question" as the 4th and last. */
export function getVisiblePrompts(config: QuickActionsConfig): PromptDef[] {
  const library = getLibrary(config)
  const visible = config.visibleIds
    .map((id) => library.find((p) => p.id === id))
    .filter((p): p is PromptDef => Boolean(p))
    .slice(0, MAX_VISIBLE)
  return [...visible, ASK_ACTION]
}

export { MAX_VISIBLE }

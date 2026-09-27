import type { QuickActionId } from "@/lib/types"

export function buildSystemPrompt(selectionText?: string): string {
  if (!selectionText) {
    return "You are ClickBuddy, an inline assistant embedded in the user's browser. Answer their requests concisely and directly, without unnecessary preamble."
  }
  return `You are ClickBuddy, an inline reading assistant embedded in the user's browser. The user highlighted this passage on the page they're currently viewing:\n\n"""${selectionText}"""\n\nAnswer their requests about it concisely and directly, without unnecessary preamble.`
}

export function actionInstruction(action: QuickActionId): string {
  switch (action) {
    case "summarize":
      return "Summarize the passage above into 3-5 key takeaways as a short bulleted list."
    case "explain":
      return "Explain the passage above in simple, plain language, as if to someone unfamiliar with the topic."
    case "notes":
      return "Extract the passage above into a short list of actionable bullet points suitable for saving as notes."
    case "ask":
      // Never actually sent — the sidebar opens straight to an empty,
      // focused composer for "ask" instead of running an instruction.
      return "Wait for the user's question."
  }
}

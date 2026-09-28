// Kept short on purpose — this is resent as-is on every single request
// (every turn of every chat), so trimming it here is a fixed per-call
// token/latency saving with no behavior change: the "answer directly, no
// preamble" instruction (the part that actually shapes reply style) is
// unchanged, just said in fewer words.
export function buildSystemPrompt(selectionText?: string): string {
  if (!selectionText) {
    return "You are ClickBuddy, a browser assistant. Answer directly and concisely — no preamble."
  }
  return `You are ClickBuddy, a browser reading assistant. The user highlighted this passage:\n\n"""${selectionText}"""\n\nAnswer directly and concisely — no preamble.`
}

import { Readability } from "@mozilla/readability"

export interface PageContent {
  title: string
  text: string
  wordCount: number
}

// Keeps the prompt (and the bill) bounded on very long pages — this is
// plenty for a summary/overview; a real research pass should use the
// original text selection instead.
const MAX_CHARS = 15_000

/**
 * Extracts the page's main readable content (article body, stripped of nav/
 * ads/sidebars) via the same library Firefox's Reader View uses. Operates
 * on a *cloned* document — Readability mutates whatever it's given, and
 * running it on the live `document` would visibly wreck the page the user
 * is looking at.
 */
export function extractPageContent(): PageContent | null {
  try {
    const clone = document.cloneNode(true) as Document
    const article = new Readability(clone).parse()
    const text = article?.textContent?.trim()
    if (!text) return null

    const wordCount = text.split(/\s+/).filter(Boolean).length
    const truncated =
      text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}\n\n[…content truncated]` : text

    return { title: article?.title || document.title, text: truncated, wordCount }
  } catch {
    return null
  }
}

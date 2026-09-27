// Lets the user hover the pinned selection in the sidebar to see exactly
// which passage on the page it refers to. Uses the CSS Custom Highlight API
// (no DOM mutation — a plain <mark> wrapper would risk breaking the host
// page's own layout/listeners) and degrades to a no-op highlight (still
// scrolls into view) on browsers that don't support it.

const HIGHLIGHT_NAME = "clickbuddy-locate"
let styleInjected = false

function ensureStyleInjected() {
  if (styleInjected) return
  styleInjected = true
  const style = document.createElement("style")
  style.textContent = `::highlight(${HIGHLIGHT_NAME}) { background-color: rgba(250, 204, 21, 0.55); color: inherit; }`
  document.head.appendChild(style)
}

function supportsCustomHighlight(): boolean {
  return typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined"
}

export function locateOnPage(range: Range) {
  try {
    const node = range.startContainer.nodeType === Node.TEXT_NODE
      ? range.startContainer.parentElement
      : (range.startContainer as Element)
    node?.scrollIntoView({ block: "center", behavior: "smooth" })

    if (supportsCustomHighlight()) {
      ensureStyleInjected()
      CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(range))
    }
  } catch {
    // Selection's original nodes may no longer exist (page re-rendered) —
    // nothing useful to do but skip the highlight.
  }
}

export function clearPageHighlight() {
  if (supportsCustomHighlight()) {
    CSS.highlights.delete(HIGHLIGHT_NAME)
  }
}

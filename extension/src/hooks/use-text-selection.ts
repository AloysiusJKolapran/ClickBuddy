import { useEffect, useState } from "react"

export interface TextSelectionInfo {
  text: string
  rect: DOMRect
  /** Cloned so it stays a stable snapshot even after the live selection changes/clears. */
  range: Range
}

/**
 * Tracks the page's active text selection, ignoring selections that land
 * inside our own shadow-root UI (so selecting AI response text doesn't
 * spawn a trigger on top of itself).
 */
export function useTextSelection(shadowRoot: ShadowRoot | null) {
  const [selection, setSelection] = useState<TextSelectionInfo | null>(null)

  useEffect(() => {
    function computeSelection(): TextSelectionInfo | null {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null

      const anchorNode = sel.anchorNode
      if (shadowRoot && anchorNode && shadowRoot.contains(anchorNode)) return null

      const text = sel.toString().trim()
      if (!text) return null

      const range = sel.getRangeAt(0)
      const rect = range.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) return null

      return { text, rect, range: range.cloneRange() }
    }

    function handleFinalize() {
      setSelection(computeSelection())
    }

    function handleSelectionChange() {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed) setSelection(null)
    }

    function handleScroll() {
      setSelection(null)
    }

    document.addEventListener("mouseup", handleFinalize)
    document.addEventListener("keyup", handleFinalize)
    document.addEventListener("selectionchange", handleSelectionChange)
    window.addEventListener("scroll", handleScroll, true)
    window.addEventListener("resize", handleScroll)

    return () => {
      document.removeEventListener("mouseup", handleFinalize)
      document.removeEventListener("keyup", handleFinalize)
      document.removeEventListener("selectionchange", handleSelectionChange)
      window.removeEventListener("scroll", handleScroll, true)
      window.removeEventListener("resize", handleScroll)
    }
  }, [shadowRoot])

  return selection
}

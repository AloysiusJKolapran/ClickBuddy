import { useEffect, useState } from "react"

export interface TextSelectionInfo {
  text: string
  rect: DOMRect
  /** Cloned so it stays a stable snapshot even after the live selection changes/clears. */
  range: Range
  /** Where the pointer released when the selection was finalized (mouseup) —
   * lets the floating trigger anchor near the actual cursor instead of only
   * the selection's bounding box, which can sit far from the cursor on a
   * multi-line selection. Null for keyboard-made selections. */
  point: { x: number; y: number } | null
}

/**
 * Tracks the page's active text selection, ignoring selections that land
 * inside our own shadow-root UI (so selecting AI response text doesn't
 * spawn a trigger on top of itself).
 */
export function useTextSelection(shadowRoot: ShadowRoot | null) {
  const [selection, setSelection] = useState<TextSelectionInfo | null>(null)

  useEffect(() => {
    function computeSelection(point: { x: number; y: number } | null): TextSelectionInfo | null {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null

      const anchorNode = sel.anchorNode
      if (shadowRoot && anchorNode && shadowRoot.contains(anchorNode)) return null

      const text = sel.toString().trim()
      if (!text) return null

      const range = sel.getRangeAt(0)
      const rect = range.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) return null

      return { text, rect, range: range.cloneRange(), point }
    }

    function handleMouseUp(e: MouseEvent) {
      setSelection(computeSelection({ x: e.clientX, y: e.clientY }))
    }

    function handleKeyUp() {
      setSelection(computeSelection(null))
    }

    function handleSelectionChange() {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed) setSelection(null)
    }

    function handleScroll() {
      setSelection(null)
    }

    document.addEventListener("mouseup", handleMouseUp)
    document.addEventListener("keyup", handleKeyUp)
    document.addEventListener("selectionchange", handleSelectionChange)
    window.addEventListener("scroll", handleScroll, true)
    window.addEventListener("resize", handleScroll)

    return () => {
      document.removeEventListener("mouseup", handleMouseUp)
      document.removeEventListener("keyup", handleKeyUp)
      document.removeEventListener("selectionchange", handleSelectionChange)
      window.removeEventListener("scroll", handleScroll, true)
      window.removeEventListener("resize", handleScroll)
    }
  }, [shadowRoot])

  return selection
}

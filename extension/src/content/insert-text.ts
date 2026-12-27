// Both paths go through execCommand("insertText"). It's deprecated but has no
// replacement: it's the only way to edit that fires the same events as real
// typing, so rich editors (Gmail, Outlook, Notion, …) accept the change
// instead of reverting it, and the user can undo it with Ctrl+Z.

export function insertIntoField(
  el: HTMLInputElement | HTMLTextAreaElement,
  start: number,
  end: number,
  original: string,
  text: string
): boolean {
  if (!el.isConnected || el.value.slice(start, end) !== original) return false
  el.focus()
  el.setSelectionRange(start, end)
  if (document.execCommand("insertText", false, text)) return true
  el.setRangeText(text, start, end, "end")
  el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }))
  return true
}

export function insertIntoRange(range: Range, original: string, text: string): boolean {
  const node = range.commonAncestorContainer
  const element = node instanceof HTMLElement ? node : node.parentElement
  if (!element?.isConnected || !element.isContentEditable) return false

  let editor = element
  while (editor.parentElement?.isContentEditable) editor = editor.parentElement
  editor.focus()

  const sel = window.getSelection()
  if (!sel) return false
  sel.removeAllRanges()
  sel.addRange(range)
  // The editor may have re-rendered or been edited since; don't overwrite
  // something the user never selected.
  if (sel.toString().trim() !== original) return false
  return document.execCommand("insertText", false, text)
}

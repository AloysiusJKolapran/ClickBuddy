import { insertIntoField, insertIntoRange } from "@/content/insert-text"

export interface Point {
  x: number
  y: number
}

/** A snapshot of what was selected, still usable after the live selection changes. */
export interface PageSelection {
  text: string
  /** Null for text fields, whose contents aren't addressable as a Range. */
  range: Range | null
  rect: DOMRect
  /** Where the pointer was released — the trigger sits near the cursor rather
   * than the selection's bounding box, which can be far away on a multi-line
   * selection. Null for keyboard-made selections. */
  point: Point | null
  editable: boolean
  /** Replaces the selected text. False if it changed or vanished in the meantime. */
  insert: (text: string) => boolean
  /** The innermost element holding the selection. */
  element: Element
  /** When it was made, to tell which frame's selection is the latest. */
  at: number
}

type TextField = HTMLInputElement | HTMLTextAreaElement

// Passwords are deliberately absent: they should never be offered to an AI.
// (Email/number inputs don't expose their selection to scripts at all.)
const TEXT_INPUT_TYPES = new Set(["text", "search", "url", "tel"])

function isTextField(el: Element | null): el is TextField {
  return (
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(el.type))
  )
}

/** The focused element, looking inside web components. */
function deepActiveElement(): Element | null {
  let el = document.activeElement
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement
  return el
}

function readField(el: TextField, point: Point | null): PageSelection | null {
  const { selectionStart: start, selectionEnd: end } = el
  if (start === null || end === null || start === end) return null
  const original = el.value.slice(start, end)
  if (!original.trim()) return null
  return {
    text: original.trim(),
    range: null,
    rect: el.getBoundingClientRect(),
    point,
    editable: !el.readOnly && !el.disabled,
    insert: (text) => insertIntoField(el, start, end, original, text),
    element: el,
    at: Date.now(),
  }
}

function readSelection(sel: Selection | null, point: Point | null): PageSelection | null {
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null
  const text = sel.toString().trim()
  if (!text) return null
  const range = sel.getRangeAt(0).cloneRange()
  const rect = range.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return null

  const node = range.commonAncestorContainer
  const element = node instanceof Element ? node : node.parentElement
  if (!element) return null
  return {
    text,
    range,
    rect,
    point,
    editable: element instanceof HTMLElement && element.isContentEditable,
    insert: (replacement) => insertIntoRange(range, text, replacement),
    element,
    at: Date.now(),
  }
}

/** `target` is where the pointer was released, used to look inside web components. */
function readPage(point: Point | null, target: EventTarget | null): PageSelection | null {
  const active = deepActiveElement()
  if (isTextField(active)) return readField(active, point)

  // The document only reports a selection made inside a web component as a
  // collapsed one at its host; the component's own root has the real one.
  const root = (target instanceof Node ? target : active)?.getRootNode()
  if (root instanceof ShadowRoot && "getSelection" in root) {
    const inner = readSelection((root.getSelection as () => Selection | null)(), point)
    if (inner) return inner
  }
  return readSelection(window.getSelection(), point)
}

/** Compares selected text regardless of how line breaks and spaces were flattened. */
export function isSameText(a: string, b: string): boolean {
  const normalize = (text: string) => text.replace(/\s+/g, " ").trim()
  return normalize(a) === normalize(b)
}

// Long enough that the trigger doesn't flicker while a keyboard selection grows.
const SETTLE_MS = 250

/**
 * Reports the page's text selection as it changes (null when it's gone).
 * Runs in every frame of every page, so it does nothing but schedule a check
 * until there's actually something selected.
 */
export function watchSelection(
  getHost: () => HTMLElement | null,
  onChange: (selection: PageSelection | null) => void
): () => void {
  const listeners = new AbortController()
  // Capture phase on window: we hear events even on pages that stop them
  // from propagating (common in editors and canvas-style apps).
  const options = { capture: true, passive: true, signal: listeners.signal }

  let current: PageSelection | null = null
  let isPointerDown = false
  let settleTimer: ReturnType<typeof setTimeout> | undefined
  let scrollFrame: number | undefined

  function update(next: PageSelection | null) {
    if (!next && !current) return
    current = next
    onChange(next)
  }

  function isOurs(e: Event) {
    const host = getHost()
    return host !== null && e.composedPath().includes(host)
  }

  function check(point: Point | null, target: EventTarget | null) {
    clearTimeout(settleTimer)
    // Focus moving into our own UI can clear the page's selection; the user
    // is still working with it.
    const host = getHost()
    if (host && document.activeElement === host) return
    update(readPage(point, target))
  }

  window.addEventListener(
    "pointerdown",
    (e) => {
      if (!isOurs(e)) isPointerDown = true
    },
    options
  )

  function onPointerEnd(e: MouseEvent) {
    isPointerDown = false
    if (isOurs(e)) return
    const point = { x: e.clientX, y: e.clientY }
    const target = e.composedPath()[0] ?? null
    // The browser finishes updating the selection just after this event
    // (e.g. clicking inside a selection clears it), so look once it has.
    clearTimeout(settleTimer)
    settleTimer = setTimeout(() => check(point, target), 0)
  }
  window.addEventListener("mouseup", onPointerEnd, options)
  // A drag can end without a mouseup (native drag-and-drop, touch gestures).
  for (const type of ["pointercancel", "dragend", "blur"] as const) {
    window.addEventListener(type, () => (isPointerDown = false), options)
  }

  // Covers everything without a mouse: keyboard, touch handles, "select all".
  document.addEventListener(
    "selectionchange",
    () => {
      if (isPointerDown) return
      clearTimeout(settleTimer)
      settleTimer = setTimeout(() => check(current?.point ?? null, null), SETTLE_MS)
    },
    options
  )

  // Follow the text when it scrolls. Pages scroll all the time without moving
  // it (chat logs, feeds, tickers), so only actual movement matters.
  function follow() {
    scrollFrame = undefined
    if (!current) return
    const { range, element, rect, point } = current
    const next = range ? range.getBoundingClientRect() : element.getBoundingClientRect()
    const dx = next.left - rect.left
    const dy = next.top - rect.top
    if (dx === 0 && dy === 0) return
    const isVisible =
      next.width > 0 &&
      next.bottom > 0 &&
      next.right > 0 &&
      next.top < window.innerHeight &&
      next.left < window.innerWidth
    update(
      isVisible
        ? { ...current, rect: next, point: point && { x: point.x + dx, y: point.y + dy } }
        : null
    )
  }
  function scheduleFollow() {
    if (current && scrollFrame === undefined) scrollFrame = requestAnimationFrame(follow)
  }
  window.addEventListener("scroll", scheduleFollow, options)
  window.addEventListener("resize", scheduleFollow, options)

  return () => {
    listeners.abort()
    clearTimeout(settleTimer)
    if (scrollFrame !== undefined) cancelAnimationFrame(scrollFrame)
  }
}

import styles from "@/index.css?inline"

/** Adapts the shared stylesheet to living inside another site's page. */
function shadowStyles(css: string): string {
  return (
    css
      // `rem` follows the *page's* root font size, so the whole UI shrank or
      // grew on sites that change it (62.5% is common). Pin it to 16px.
      .replace(/(-?\d*\.?\d+)rem\b/g, (_, n: string) => `${parseFloat(n) * 16}px`)
      // @property has no effect inside a shadow root, which silently broke
      // every shadow and ring. Tailwind ships plain fallbacks for browsers
      // without @property; turn those on.
      .replace(/(@layer properties\s*\{\s*@supports )[^{]+\{/, "$1(display:block){")
      .replace(/@property[^{]+\{[^}]*\}/g, "")
      // @font-face doesn't work in here either; the system font is used instead.
      .replace(/@font-face\s*\{[^}]*\}/g, "")
  )
}

const ROOT_STYLE = `
  #root {
    font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif;
    color: var(--foreground); text-align: left; direction: ltr; color-scheme: light;
    -webkit-font-smoothing: antialiased;
  }
  #root.dark { color-scheme: dark; }
  #root button { cursor: pointer; }
`

// Set inline and !important because the host element itself lives in the
// page, where the site's own CSS applies — and a common reset like
// `div:empty { display: none }` would otherwise hide ClickBuddy entirely.
const HOST_STYLE = {
  all: "initial",
  display: "block",
  position: "fixed",
  inset: "0 auto auto 0",
  width: "0",
  height: "0",
  overflow: "visible",
  "pointer-events": "auto",
  "z-index": "2147483647",
}

export interface Host {
  element: HTMLElement
  /** Holds the React tree and its popups, and carries the light/dark class. */
  root: HTMLElement
  /** Makes sure we're above whatever currently covers the page near `context`. */
  raise: (context?: Element | null) => void
  destroy: () => void
}

export function createHost(): Host {
  const element = document.createElement("div")
  element.id = "clickbuddy-host"
  for (const [property, value] of Object.entries(HOST_STYLE)) {
    element.style.setProperty(property, value, "important")
  }
  // "manual" popovers join the browser's top layer, above any z-index, and
  // aren't dismissed by the page.
  element.popover = "manual"

  const shadow = element.attachShadow({ mode: "open" })
  const sheet = document.createElement("style")
  sheet.textContent = shadowStyles(styles) + ROOT_STYLE
  const root = document.createElement("div")
  root.id = "root"
  shadow.append(sheet, root)

  // Typing in our composer shouldn't trigger the page's keyboard shortcuts
  // (Gmail archives mail on "e", GitHub opens search on "/", …). Escape is
  // let through while one of our menus is open, because the menu library
  // listens for it on the document.
  function contain(e: Event) {
    const isMenuEscape =
      e instanceof KeyboardEvent && e.key === "Escape" && root.querySelector("[data-open]")
    if (!isMenuEscape) e.stopPropagation()
  }
  const keyEvents = ["keydown", "keypress", "keyup", "paste", "copy", "cut"]
  // And clicking or focusing us shouldn't count as "outside" the page's own
  // popups, which commonly close themselves (or grab focus back) when it does.
  const outsideEvents = ["pointerdown", "mousedown", "touchstart", "click", "focusin"]
  for (const type of [...keyEvents, ...outsideEvents]) {
    element.addEventListener(type, contain, { passive: true })
  }

  function raise(context?: Element | null) {
    // While a modal dialog is open or an element is fullscreen, Chrome makes
    // everything outside it unclickable — so move inside. (A bare video or
    // embedded frame can't contain us; nothing can be selected there anyway.)
    const modals = document.querySelectorAll("dialog:modal")
    const fullscreen = document.fullscreenElement
    const parent =
      context?.closest("dialog:modal") ??
      modals[modals.length - 1] ??
      (fullscreen?.matches("video, iframe, img, canvas") ? null : fullscreen) ??
      document.documentElement
    if (element.parentNode !== parent) parent.append(element)
    if (!element.matches(":popover-open")) element.showPopover()
  }

  // When what we moved into closes, move back out rather than vanish with it.
  const listeners = new AbortController()
  const options = { capture: true, signal: listeners.signal }
  document.addEventListener("close", () => raise(), options)
  document.addEventListener("fullscreenchange", () => raise(), options)

  raise()
  return {
    element,
    root,
    raise,
    destroy: () => {
      listeners.abort()
      element.remove()
    },
  }
}

// The companion is ClickBuddy in its own small window. It's what the
// system-wide shortcut opens, and the fallback on pages where Chrome doesn't
// allow extensions to run (chrome://, the Web Store, the PDF viewer, …).

/** What the opener wants the companion to start with. Travels through
 * storage.session (memory only, extension pages only) rather than the URL,
 * so selected text never lands in browser history. */
export interface CompanionHandoff {
  text?: string
  notice?: string
}

const HANDOFF_KEY = "clickbuddy:companionHandoff"
const WINDOW_KEY = "clickbuddy:companionWindow"

export async function openCompanion(handoff: CompanionHandoff = {}) {
  await chrome.storage.session.set({ [HANDOFF_KEY]: handoff })

  const stored = await chrome.storage.session.get(WINDOW_KEY)
  const existingId = stored[WINDOW_KEY] as number | undefined
  if (existingId !== undefined) {
    try {
      await chrome.windows.update(existingId, { focused: true, state: "normal" })
      return
    } catch {
      // It was closed since — open a new one below.
    }
  }
  const created = await chrome.windows.create({
    url: chrome.runtime.getURL("chat.html?compact=1"),
    type: "popup",
    width: 440,
    height: 660,
    focused: true,
  })
  if (created?.id !== undefined) await chrome.storage.session.set({ [WINDOW_KEY]: created.id })
}

/** Companion side: receives the waiting handoff, and any later one sent while the window is already open. */
export function onCompanionHandoff(callback: (handoff: CompanionHandoff) => void): () => void {
  async function take() {
    const stored = await chrome.storage.session.get(HANDOFF_KEY)
    const handoff = stored[HANDOFF_KEY] as CompanionHandoff | undefined
    if (!handoff) return
    await chrome.storage.session.remove(HANDOFF_KEY)
    callback(handoff)
  }
  function listener(changes: Record<string, chrome.storage.StorageChange>, area: string) {
    if (area === "session" && changes[HANDOFF_KEY]?.newValue) void take()
  }
  void take()
  chrome.storage.onChanged.addListener(listener)
  return () => chrome.storage.onChanged.removeListener(listener)
}

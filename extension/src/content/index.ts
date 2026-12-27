// Runs in every frame of every page, so it stays tiny: it watches for a
// selection or an "open" request and only then loads the actual UI (React,
// styles, icons). Keep heavy imports out of this file.
import type { ContentUI } from "@/content/ui"
import { isSameText, watchSelection, type PageSelection } from "@/content/selection"
import type { ContentMessage, OpenAskReply } from "@/lib/messaging"

const TAKEOVER_EVENT = "clickbuddy:takeover"
const isTopFrame = window === window.top
// Ad slots and tracking pixels are iframes too — no room for a UI there.
const MIN_FRAME = { width: 200, height: 80 }

let ui: ContentUI | null = null
let loading: Promise<ContentUI> | null = null
let selection: PageSelection | null = null
/** Selections an iframe has sent to the top frame, so that Insert on any
 * reply comes back to the passage that reply was about. */
const sharedSelections = new Map<string, PageSelection>()

function loadUI(): Promise<ContentUI> {
  loading ??= import("@/content/ui").then(({ mountUI }) => {
    ui = mountUI({
      isTopFrame,
      onShared: (id, shared) => sharedSelections.set(id, shared),
      onDismissSelection: () => {
        selection = null
        ui?.setSelection(null)
      },
    })
    return ui
  })
  return loading
}

function isOrphaned() {
  return !chrome.runtime?.id
}

const stopWatching = watchSelection(
  () => ui?.host ?? null,
  (next) => {
    // The extension was reloaded or removed; this copy can't do anything anymore.
    if (isOrphaned()) {
      dispose()
      return
    }
    selection = next
    if (ui) {
      ui.setSelection(next)
      return
    }
    if (!next) return
    if (window.innerWidth < MIN_FRAME.width || window.innerHeight < MIN_FRAME.height) return
    void loadUI().then((loaded) => loaded.setSelection(selection))
  }
)

function onMessage(
  message: ContentMessage,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: boolean | OpenAskReply) => void
) {
  switch (message?.type) {
    case "open-ask":
      if (!isTopFrame) return
      {
        // Text from the right-click menu is what the user is pointing at. Our
        // own record of it is better (it can be inserted into), but only if
        // it's the same text and not some earlier selection.
        const { text } = message
        const own = selection && (!text || isSameText(selection.text, text)) ? selection : null
        void loadUI().then((loaded) => loaded.openAsk(own, message))
        sendResponse({ selectedAt: own?.at ?? 0 })
      }
      return
    case "open-frame-session":
      if (!isTopFrame) return
      void loadUI().then((loaded) => loaded.openFrameSession(message))
      sendResponse(true)
      return
    case "share-selection":
      if (isTopFrame || !selection) return
      if (message.text ? !isSameText(selection.text, message.text) : selection.at < message.after) {
        return
      }
      void loadUI().then((loaded) => loaded.shareSelection(selection))
      return
    case "insert":
      sendResponse(sharedSelections.get(message.selectionId)?.insert(message.text) ?? false)
      return
  }
}
chrome.runtime.onMessage.addListener(onMessage)

function dispose() {
  stopWatching()
  document.removeEventListener(TAKEOVER_EVENT, dispose)
  if (!isOrphaned()) chrome.runtime.onMessage.removeListener(onMessage)
  ui?.destroy()
  ui = null
}

// After an extension update, a fresh copy may be injected next to the old
// one. The newcomer tells its predecessor to clean up after itself.
document.dispatchEvent(new CustomEvent(TAKEOVER_EVENT))
document.getElementById("clickbuddy-host")?.remove()
document.addEventListener(TAKEOVER_EVENT, dispose)

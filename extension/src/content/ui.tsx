import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App, type AppState, type Session } from "@/content/App"
import { createHost } from "@/content/host"
import type { PageSelection } from "@/content/selection"
import { sendToBackground, type ContentMessage } from "@/lib/messaging"
import { PortalContainerProvider } from "@/lib/portal-container"
import { ASK_ACTION, findPrompt, getQuickActionsConfig, type PromptDef } from "@/lib/quick-actions"

type MessageOf<T extends ContentMessage["type"]> = Extract<ContentMessage, { type: T }>

export interface ContentUI {
  host: HTMLElement
  setSelection: (selection: PageSelection | null) => void
  openAsk: (selection: PageSelection | null, message: MessageOf<"open-ask">) => void
  openFrameSession: (message: MessageOf<"open-frame-session">) => void
  shareSelection: (selection: PageSelection | null) => void
  destroy: () => void
}

interface Options {
  isTopFrame: boolean
  onShared: (id: string, selection: PageSelection) => void
  onDismissSelection: () => void
}

export function mountUI({ isTopFrame, onShared, onDismissSelection }: Options): ContentUI {
  const host = createHost()
  const reactRoot = createRoot(host.root)
  let state: AppState = { selection: null, session: null }
  let sessionId = 0
  let sharedCount = 0

  function setState(partial: Partial<AppState>) {
    state = { ...state, ...partial }
    reactRoot.render(
      <StrictMode>
        <PortalContainerProvider container={host.root}>
          <App
            {...state}
            themeRoot={host.root}
            onSelectAction={openSelection}
            onClose={() => setState({ session: null })}
          />
        </PortalContainerProvider>
      </StrictMode>
    )
  }

  function openSession(session: Omit<Session, "id">) {
    sessionId += 1
    setState({ session: { ...session, id: sessionId }, selection: null })
  }

  function shareSelection(selection: PageSelection | null, action: PromptDef = ASK_ACTION) {
    if (!selection) return
    sharedCount += 1
    const selectionId = `${sharedCount}-${Date.now()}`
    onShared(selectionId, selection)
    const { text, editable } = selection
    void sendToBackground({ type: "frame-session", selectionId, text, actionId: action.id, editable })
  }

  /** The user picked an action for the current selection. */
  function openSelection(action: PromptDef) {
    const { selection } = state
    if (!selection) return
    onDismissSelection()
    // Iframes are often too small to hold a chat, so the page itself shows it.
    if (!isTopFrame) {
      shareSelection(selection, action)
      return
    }
    host.raise(selection.element)
    openSession({
      action,
      text: selection.text,
      range: selection.range,
      insert: selection.editable ? async (text) => selection.insert(text) : undefined,
    })
  }

  setState({})

  return {
    host: host.element,
    setSelection: (selection) => {
      if (selection) host.raise(selection.element)
      setState({ selection })
    },
    openAsk: (selection, { readPage, text }) => {
      if (selection && !readPage) {
        setState({ selection })
        openSelection(ASK_ACTION)
        return
      }
      host.raise()
      openSession({ action: ASK_ACTION, text: text ?? "", range: null, readPage })
    },
    openFrameSession: ({ frameId, selectionId, text, actionId, editable }) => {
      void getQuickActionsConfig().then((config) => {
        host.raise()
        openSession({
          action: findPrompt(config, actionId) ?? ASK_ACTION,
          text,
          range: null,
          insert: editable
            ? async (replacement) =>
                (await sendToBackground<boolean>({
                  type: "frame-insert",
                  frameId,
                  selectionId,
                  text: replacement,
                })) === true
            : undefined,
        })
      })
    },
    shareSelection,
    destroy: () => {
      reactRoot.unmount()
      host.destroy()
    },
  }
}

import { lazy, Suspense, useEffect, useRef, useState } from "react"
import { useTextSelection } from "@/hooks/use-text-selection"
import { useTheme } from "@/lib/theme"
import { FloatingTrigger } from "@/content/components/floating-trigger"
import type { OpenAskMessage } from "@/lib/messaging"
import { ASK_ACTION, type PromptDef } from "@/lib/quick-actions"

// Lazy — this content script is injected into *every* page, but Sidebar's
// dependency graph (Markdown/marked/dompurify, Readability) only matters
// once the user actually opens ClickBuddy. Deferring the fetch/parse of
// that weight until the first real session keeps every page's baseline
// load unaffected by a feature it hasn't touched yet.
const Sidebar = lazy(() =>
  import("@/content/components/sidebar").then((m) => ({ default: m.Sidebar }))
)

interface Session {
  text: string
  range: Range | null
  action: PromptDef
  autoReadPage?: boolean
}

export function App({
  shadowRoot,
  themeRoot,
}: {
  shadowRoot: ShadowRoot
  /** The light-DOM host element the shadow root is attached to — its class list is what `:host(.dark)` in index.css matches against. */
  themeRoot: HTMLElement
}) {
  const selection = useTextSelection(shadowRoot)
  const [session, setSession] = useState<Session | null>(null)
  useTheme(themeRoot)

  // Read via a ref (not the `selection` closure variable) so this listener
  // — registered once — still sees whatever is selected *at the moment the
  // message arrives*, not whatever was selected when the effect first ran.
  const selectionRef = useRef(selection)
  useEffect(() => {
    selectionRef.current = selection
  }, [selection])

  // The toolbar popup's "Ask ClickBuddy"/"Read this page" buttons and the
  // keyboard shortcut all send this — open based on whatever's currently
  // selected, or a blank composer if nothing is (unless readPage is set,
  // which pulls in the whole page instead of waiting on a selection).
  useEffect(() => {
    function listener(message: OpenAskMessage) {
      if (message?.type === "open-ask") {
        const current = selectionRef.current
        setSession(
          current && !message.readPage
            ? { text: current.text, range: current.range, action: ASK_ACTION }
            : { text: "", range: null, action: ASK_ACTION, autoReadPage: message.readPage }
        )
      }
    }
    chrome.runtime.onMessage.addListener(listener)
    return () => chrome.runtime.onMessage.removeListener(listener)
  }, [])

  return (
    <>
      {selection && !session && (
        <FloatingTrigger
          rect={selection.rect}
          point={selection.point}
          onSelectAction={(action) =>
            setSession({ text: selection.text, range: selection.range, action })
          }
        />
      )}
      {session && (
        <Suspense fallback={null}>
          <Sidebar
            selectionText={session.text}
            selectionRange={session.range}
            initialAction={session.action}
            autoReadPage={session.autoReadPage}
            onClose={() => setSession(null)}
          />
        </Suspense>
      )}
    </>
  )
}

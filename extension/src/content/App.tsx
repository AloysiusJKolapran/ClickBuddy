import { useEffect, useRef, useState } from "react"
import { useTextSelection } from "@/hooks/use-text-selection"
import { FloatingTrigger } from "@/content/components/floating-trigger"
import { Sidebar } from "@/content/components/sidebar"
import type { OpenAskMessage } from "@/lib/messaging"
import type { QuickActionId } from "@/lib/types"

interface Session {
  text: string
  range: Range | null
  action: QuickActionId
}

export function App({ shadowRoot }: { shadowRoot: ShadowRoot }) {
  const selection = useTextSelection(shadowRoot)
  const [session, setSession] = useState<Session | null>(null)

  // Read via a ref (not the `selection` closure variable) so this listener
  // — registered once — still sees whatever is selected *at the moment the
  // message arrives*, not whatever was selected when the effect first ran.
  const selectionRef = useRef(selection)
  useEffect(() => {
    selectionRef.current = selection
  }, [selection])

  // The toolbar popup's "Ask ClickBuddy" button and the keyboard shortcut
  // both send this — open based on whatever's currently selected, or a
  // blank composer if nothing is.
  useEffect(() => {
    function listener(message: OpenAskMessage) {
      if (message?.type === "open-ask") {
        const current = selectionRef.current
        setSession(
          current
            ? { text: current.text, range: current.range, action: "ask" }
            : { text: "", range: null, action: "ask" }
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
          onSelectAction={(action) =>
            setSession({ text: selection.text, range: selection.range, action })
          }
        />
      )}
      {session && (
        <Sidebar
          selectionText={session.text}
          selectionRange={session.range}
          initialAction={session.action}
          onClose={() => setSession(null)}
        />
      )}
    </>
  )
}

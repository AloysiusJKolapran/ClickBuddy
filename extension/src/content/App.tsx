import { useEffect, useState } from "react"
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

  // The toolbar popup's "Ask ClickBuddy" button sends this — opens straight
  // to an empty composer, no page selection required.
  useEffect(() => {
    function listener(message: OpenAskMessage) {
      if (message?.type === "open-ask") {
        setSession({ text: "", range: null, action: "ask" })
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

import { useState } from "react"
import { useTextSelection } from "@/hooks/use-text-selection"
import { FloatingTrigger } from "@/content/components/floating-trigger"
import { Sidebar } from "@/content/components/sidebar"
import type { QuickActionId } from "@/lib/types"

interface Session {
  text: string
  range: Range
  action: QuickActionId
}

export function App({ shadowRoot }: { shadowRoot: ShadowRoot }) {
  const selection = useTextSelection(shadowRoot)
  const [session, setSession] = useState<Session | null>(null)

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

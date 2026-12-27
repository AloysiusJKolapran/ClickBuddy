import { lazy, Suspense } from "react"
import { FloatingTrigger } from "@/content/components/floating-trigger"
import type { PageSelection } from "@/content/selection"
import type { PromptDef } from "@/lib/quick-actions"
import { useTheme } from "@/lib/theme"

// Loaded on first use: the chat brings markdown and page-reading libraries
// that the selection menu doesn't need.
const Sidebar = lazy(() =>
  import("@/content/components/sidebar").then((m) => ({ default: m.Sidebar }))
)

/** One request to open ClickBuddy. A new one arriving while the chat is
 * already open continues in the same chat. */
export interface Session {
  id: number
  action: PromptDef
  /** The selected text, or "" when opened without a selection. */
  text: string
  /** Where the text is on the page, if it can be pointed at. */
  range: Range | null
  /** Replaces the selected text; absent when it isn't editable. */
  insert?: (text: string) => Promise<boolean>
  readPage?: boolean
}

export interface AppState {
  selection: PageSelection | null
  session: Session | null
}

export function App({
  selection,
  session,
  themeRoot,
  onSelectAction,
  onClose,
}: AppState & {
  themeRoot: HTMLElement
  onSelectAction: (action: PromptDef) => void
  onClose: () => void
}) {
  useTheme(themeRoot)
  return (
    <>
      {session && (
        <Suspense fallback={null}>
          <Sidebar session={session} onClose={onClose} />
        </Suspense>
      )}
      {selection && (
        <FloatingTrigger
          rect={selection.rect}
          point={selection.point}
          onSelectAction={onSelectAction}
        />
      )}
    </>
  )
}

import { useCallback, useEffect, useState } from "react"
import { ArrowLeft, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { ChatSummary, SavedChat } from "../electron/shared"

export function HistoryView({
  onBack,
  onOpen,
  onDeleted,
}: {
  onBack: () => void
  onOpen: (chat: SavedChat) => void
  /** Called without an id when everything was deleted. */
  onDeleted: (id?: string) => void
}) {
  const [chats, setChats] = useState<ChatSummary[] | null>(null)
  const [isConfirming, setIsConfirming] = useState(false)

  const refresh = useCallback(async () => setChats(await window.clickbuddy.listChats()), [])
  useEffect(() => {
    void window.clickbuddy.listChats().then(setChats)
  }, [])

  return (
    <div
      className="flex h-full flex-col"
      onKeyDown={(e) => {
        if (e.key === "Escape") onBack()
      }}
    >
      <header className="flex shrink-0 items-center gap-1 border-b px-2 py-1.5">
        <Button autoFocus variant="ghost" size="icon-sm" aria-label="Back" onClick={onBack}>
          <ArrowLeft />
        </Button>
        <h1 className="text-sm font-medium">Past chats</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {chats?.length === 0 && (
          <p className="p-6 text-center text-sm text-muted-foreground">No saved chats.</p>
        )}
        <ul>
          {chats?.map((chat) => (
            <li key={chat.id} className="flex items-center gap-1 rounded-lg hover:bg-muted">
              <button
                type="button"
                className="min-w-0 flex-1 px-2 py-2 text-left"
                onClick={async () => {
                  const full = await window.clickbuddy.getChat(chat.id)
                  if (full) onOpen(full)
                }}
              >
                <span className="block truncate text-sm">{chat.title}</span>
                <span className="block text-xs text-muted-foreground">
                  {new Date(chat.updatedAt).toLocaleString(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete ${chat.title}`}
                title="Delete"
                onClick={async () => {
                  await window.clickbuddy.deleteChat(chat.id)
                  onDeleted(chat.id)
                  await refresh()
                }}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      </div>
      <footer className="flex shrink-0 items-center gap-2 border-t p-2.5 text-xs text-muted-foreground">
        {isConfirming ? (
          <>
            <span className="mr-auto">Delete every chat? This can't be undone.</span>
            <Button size="sm" variant="ghost" onClick={() => setIsConfirming(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={async () => {
                await window.clickbuddy.deleteAllChats()
                setIsConfirming(false)
                onDeleted()
                await refresh()
              }}
            >
              Delete all
            </Button>
          </>
        ) : (
          <>
            <span className="mr-auto">Saved encrypted on this PC.</span>
            <Button
              size="sm"
              variant="ghost"
              disabled={!chats?.length}
              onClick={() => setIsConfirming(true)}
            >
              Delete all
            </Button>
          </>
        )}
      </footer>
    </div>
  )
}

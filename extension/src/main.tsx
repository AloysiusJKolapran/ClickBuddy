import { StrictMode, useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import { AppWindow, FileText, KeyRound, MessageCircleQuestion } from "lucide-react"
import { Button } from "@/components/ui/button"
import { relativeTime } from "@/lib/chat-history"
import { sendToBackground, type BackgroundMessage } from "@/lib/messaging"
import { getRecentPageChats, isArchived, type PageChat } from "@/lib/page-chats"
import { BRAND_ICON_URL } from "@/lib/brand"
import { useTheme } from "@/lib/theme"
import { PROVIDERS } from "@/lib/types"
import { cn } from "@/lib/utils"

const MAX_SHOWN = 6

type RecentChat = PageChat & { id: string }

/** Closing the popup kills its scripts, so the background does the work and
 * we only close once it has the message. */
async function sendAndClose(message: BackgroundMessage) {
  await sendToBackground(message)
  window.close()
}

function ChatHistoryItem({ chat }: { chat: RecentChat }) {
  const provider = PROVIDERS.find((p) => p.id === chat.provider)
  const lastMessage = chat.messages.at(-1)

  return (
    <button
      type="button"
      onClick={() =>
        sendAndClose(
          // A closed chat no longer opens on its page, only on the Home page.
          isArchived(chat.id) || !chat.url
            ? { type: "open-home", chatId: chat.id }
            : { type: "reopen-page-chat", url: chat.url }
        )
      }
      className="flex w-full flex-col gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent"
    >
      <span className="flex items-center gap-1.5">
        <span className={cn("size-1.5 shrink-0 rounded-full", provider?.dotClassName)} />
        <span className="truncate text-xs font-medium">{chat.title}</span>
      </span>
      {lastMessage && (
        <span className="truncate pl-3 text-[11px] text-muted-foreground">
          {lastMessage.content}
        </span>
      )}
      <span className="pl-3 text-[10px] text-muted-foreground/70">
        {relativeTime(chat.updatedAt)}
      </span>
    </button>
  )
}

function Popup() {
  const [chats, setChats] = useState<RecentChat[]>([])
  useTheme(document.documentElement)

  useEffect(() => {
    getRecentPageChats().then((all) => setChats(all.slice(0, MAX_SHOWN)))
  }, [])

  return (
    <div className="flex w-80 flex-col gap-3 p-4">
      <div className="flex items-center gap-1.5 font-medium">
        <img src={BRAND_ICON_URL} alt="" className="size-5" />
        ClickBuddy
      </div>
      <p className="text-sm text-muted-foreground">
        Highlight text on any page to summarize, explain, or chat about it — or just
        ask something directly, no selection needed.
      </p>
      <Button
        size="sm"
        onClick={() => sendAndClose({ type: "open-active-tab" })}
      >
        <MessageCircleQuestion className="size-4" />
        Ask ClickBuddy
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => sendAndClose({ type: "open-active-tab", readPage: true })}
      >
        <FileText className="size-4" />
        Read this page
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => sendAndClose({ type: "open-companion" })}
      >
        <AppWindow className="size-4" />
        Open in its own window
      </Button>
      <Button size="sm" variant="ghost" onClick={() => sendAndClose({ type: "open-options" })}>
        <KeyRound className="size-4" />
        Connect ChatGPT / Claude / Gemini
      </Button>

      {chats.length > 0 && (
        <div className="flex flex-col gap-1 border-t pt-2">
          <span className="px-2 text-[11px] font-medium text-muted-foreground">
            Recent chats
          </span>
          {chats.map((chat) => (
            <ChatHistoryItem key={chat.id} chat={chat} />
          ))}
        </div>
      )}

      <p className="text-center text-[10px] text-muted-foreground/60">
        v{chrome.runtime.getManifest().version}
      </p>
    </div>
  )
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Popup />
  </StrictMode>
)

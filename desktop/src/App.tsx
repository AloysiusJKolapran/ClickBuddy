import { useEffect, useRef, useState } from "react"
import { History, Settings, SquarePen } from "lucide-react"
import { MessageList } from "@/components/chat/message-list"
import { Button } from "@/components/ui/button"
import { useChat } from "@/hooks/use-chat"
import { BUILTIN_PROMPTS } from "@/lib/quick-actions"
import { PROVIDERS } from "@/lib/types"
import type { AppStatus, ClipboardText, SavedChat } from "../electron/shared"
import { Composer } from "./composer"
import { HistoryView } from "./history-view"
import { SettingsView } from "./settings-view"

const ACTIONS = BUILTIN_PROMPTS.filter((p) => p.instruction !== null)
// About 15,000 words, which every model used here can take in one go.
const MAX_PASSAGE_CHARS = 90_000

function buildSystemPrompt(passage: string | null): string {
  const base =
    "You are ClickBuddy, a writing and reading assistant. Answer directly and concisely, with no preamble."
  if (!passage) return base
  return `${base}\n\nThe user is asking about this passage:\n\n"""${passage.slice(0, MAX_PASSAGE_CHARS)}"""`
}

function isReady(status: AppStatus): boolean {
  return status.service === "google" ? status.hasGeminiKey : status.hasClaudeCode
}

export function App() {
  const [status, setStatus] = useState<AppStatus | null>(null)
  const service = status?.service ?? "google"
  const { messages, live, send, stop, retry, load } = useChat(service)
  const [chatId, setChatId] = useState(() => crypto.randomUUID() as string)
  const [passage, setPassage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [view, setView] = useState<"chat" | "history" | "settings">("chat")
  const inputRef = useRef<HTMLTextAreaElement>(null)
  /** The last copied text used, since it stays on the clipboard. */
  const lastTextRef = useRef<string | null>(null)
  /** What's already on disk, so opening an old chat doesn't save it again. */
  const savedRef = useRef(messages)

  function openChat(chat: SavedChat | null) {
    savedRef.current = chat?.messages ?? []
    load(savedRef.current)
    setChatId(chat?.id ?? crypto.randomUUID())
    setPassage(chat?.passage ?? null)
    setNotice(null)
    setView("chat")
  }

  function onClipboardText({ text, isSecret }: ClipboardText) {
    const isEmptyChat = !passage && messages.length === 0
    // Without new text, the shortcut just returns to the chat that's open.
    if (text && (text !== lastTextRef.current || isEmptyChat)) {
      lastTextRef.current = text
      // New text starts a new chat, unless a reply is still being written.
      if (!live) openChat(null)
      setPassage(text)
    }
    setNotice(
      isSecret ? "What you copied is marked as a password, so ClickBuddy didn't read it." : null
    )
    inputRef.current?.focus()
  }

  // Subscribe once, but always run the latest version of the handler.
  const onClipboardTextRef = useRef(onClipboardText)
  useEffect(() => {
    onClipboardTextRef.current = onClipboardText
  })
  useEffect(() => {
    void window.clickbuddy.getStatus().then(setStatus)
    return window.clickbuddy.onClipboardText((found) => onClipboardTextRef.current(found))
  }, [])

  useEffect(() => {
    if (messages.length === 0 || messages === savedRef.current) return
    savedRef.current = messages
    const first = messages.find((m) => m.role === "user")
    const title = [first?.content, first?.quote].filter(Boolean).join(": ").slice(0, 80)
    window.clickbuddy
      .saveChat({
        id: chatId,
        title: title || "Chat",
        updatedAt: Date.now(),
        passage: passage ?? undefined,
        messages,
      })
      .catch(() => setNotice("This chat couldn't be saved. It will be gone when you close it."))
  }, [messages, chatId, passage])

  function ask(content: string, prompt?: string) {
    setNotice(null)
    const isNewPassage = passage && !messages.some((m) => m.quote === passage)
    send({
      message: { content, quote: isNewPassage ? passage : undefined },
      prompt,
      systemPrompt: buildSystemPrompt(passage),
    })
  }

  if (!status) return null

  if (view === "settings" || !isReady(status)) {
    return (
      <SettingsView
        status={status}
        onChange={setStatus}
        onBack={isReady(status) ? () => setView("chat") : undefined}
      />
    )
  }

  if (view === "history") {
    return (
      <HistoryView
        onBack={() => setView("chat")}
        onOpen={openChat}
        onDeleted={(id) => {
          // Otherwise the open chat would be saved again by its next message.
          if (id === undefined || id === chatId) {
            openChat(null)
            setView("history")
          }
        }}
      />
    )
  }

  return (
    <div
      className="flex h-full flex-col"
      onKeyDown={(e) => {
        if (e.key === "Escape") window.clickbuddy.hide()
      }}
    >
      <header className="flex shrink-0 items-center gap-1 border-b px-2 py-1.5">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Past chats"
          title="Past chats"
          onClick={() => setView("history")}
        >
          <History />
        </Button>
        <button
          type="button"
          className="mx-auto rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
          title="Change where your text goes"
          onClick={() => setView("settings")}
        >
          {service === "google" ? "Sends to Google Gemini" : "Sends to Claude"}
        </button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Settings"
          title="Settings"
          onClick={() => setView("settings")}
        >
          <Settings />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="New chat"
          title="New chat"
          onClick={() => {
            openChat(null)
            inputRef.current?.focus()
          }}
        >
          <SquarePen />
        </Button>
      </header>

      <MessageList
        messages={messages}
        live={live}
        provider={PROVIDERS.find((p) => p.id === service)!}
        onRetry={retry}
        empty={
          passage ? (
            <PassageView passage={passage} onAction={ask} />
          ) : (
            <Welcome shortcut={status.shortcut} />
          )
        }
      />
      {notice && (
        <p role="status" className="border-t px-3 py-2 text-xs text-muted-foreground">
          {notice}
        </p>
      )}
      <Composer
        inputRef={inputRef}
        isBusy={live !== null}
        placeholder={passage ? "Ask about this text" : "Ask a question"}
        onSend={(text) => ask(text)}
        onStop={stop}
      />
    </div>
  )
}

function PassageView({
  passage,
  onAction,
}: {
  passage: string
  onAction: (label: string, instruction: string) => void
}) {
  return (
    <div className="flex flex-col gap-3 p-3">
      <figure className="rounded-lg bg-muted px-3 py-2">
        <figcaption className="mb-1 text-xs text-muted-foreground">
          Text you copied
        </figcaption>
        <blockquote className="line-clamp-6 text-sm break-words whitespace-pre-wrap">
          {passage}
        </blockquote>
      </figure>
      {passage.length > MAX_PASSAGE_CHARS && (
        <p className="text-xs text-muted-foreground">
          This is long, so only about the first 15,000 words will be used.
        </p>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        {ACTIONS.map((action) => (
          <Button
            key={action.id}
            variant="outline"
            className="justify-start"
            title={action.description}
            onClick={() => onAction(action.label, action.instruction!)}
          >
            {action.label}
          </Button>
        ))}
      </div>
    </div>
  )
}

function Welcome({ shortcut }: { shortcut: string | null }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <img src="/icon.png" alt="" className="size-14" />
      {shortcut === null ? (
        <p className="max-w-xs text-sm text-muted-foreground">
          Other apps are using all of ClickBuddy's shortcuts. Open it from the icon near the clock,
          and paste your text here.
        </p>
      ) : (
        <p className="max-w-xs text-sm text-muted-foreground">
          Copy text in any app, then press{" "}
          <kbd className="rounded border bg-muted px-1.5 py-0.5 font-sans text-xs text-foreground">
            {shortcut}
          </kbd>
          , or ask a question below.
        </p>
      )}
    </div>
  )
}

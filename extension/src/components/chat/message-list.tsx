import { memo, useEffect, useRef, useState } from "react"
import { Check, Copy, ExternalLink, FileText, Replace, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Markdown } from "@/content/components/markdown"
import type { LiveReply } from "@/hooks/use-chat"
import { copyText } from "@/lib/clipboard"
import type { ChatMessage, ProviderInfo } from "@/lib/types"
import { cn } from "@/lib/utils"

const BUBBLE = "max-w-[min(88%,36rem)] rounded-xl px-3 py-2"
const COPIED_MS = 1800

/** Brief "done" feedback on a button after a successful click. */
function useConfirmation() {
  const [isShown, setIsShown] = useState(false)
  useEffect(() => {
    if (!isShown) return
    const timer = setTimeout(() => setIsShown(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [isShown])
  return [isShown, () => setIsShown(true)] as const
}

function CopyButton({ text }: { text: string }) {
  const [isCopied, confirm] = useConfirmation()
  return (
    <Button
      size="xs"
      variant="ghost"
      onClick={async () => {
        if (await copyText(text)) confirm()
      }}
    >
      {isCopied ? <Check /> : <Copy />}
      {isCopied ? "Copied" : "Copy"}
    </Button>
  )
}

function InsertButton({ onInsert }: { onInsert: () => Promise<boolean> }) {
  const [state, setState] = useState<"idle" | "inserted" | "failed">("idle")
  if (state === "failed") {
    return (
      <span className="text-xs text-destructive">
        The original text changed — copy this instead.
      </span>
    )
  }
  return (
    <Button
      size="xs"
      disabled={state === "inserted"}
      onClick={async () => setState((await onInsert()) ? "inserted" : "failed")}
      title="Replace the text you selected on the page with this"
    >
      {state === "inserted" ? <Check /> : <Replace />}
      {state === "inserted" ? "Inserted" : "Insert"}
    </Button>
  )
}

/** None of the providers' web apps can be opened with a chat prefilled, so
 * the conversation goes to the clipboard, ready to paste there. */
function OpenInProviderLink({
  provider,
  getTranscript,
}: {
  provider: ProviderInfo
  getTranscript: () => string
}) {
  const [isCopied, confirm] = useConfirmation()
  return (
    <a
      href={provider.webAppUrl}
      target="_blank"
      rel="noopener noreferrer"
      onClick={async () => {
        if (await copyText(getTranscript())) confirm()
      }}
      className="ml-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      title={`Copies this conversation and opens ${provider.label} in a new tab, so you can paste it there`}
    >
      {isCopied ? "Copied, paste it in" : `Open in ${provider.label}`}
      <ExternalLink className="size-3" />
    </a>
  )
}

interface BubbleProps {
  message: ChatMessage
  provider: ProviderInfo
  onInsert?: () => Promise<boolean>
  getTranscript?: (uptoId: string) => string
  onRetry?: () => void
}

// Memoized: without this, every message in the chat re-renders each time a
// word arrives in the newest one.
const Bubble = memo(function Bubble({
  message,
  provider,
  onInsert,
  getTranscript,
  onRetry,
}: BubbleProps) {
  if (message.role === "system") {
    return (
      <div className="self-center rounded-full bg-muted px-2.5 py-1 text-center text-[11px] text-muted-foreground">
        {message.content}
      </div>
    )
  }
  if (message.role === "error") {
    return (
      <div
        role="alert"
        className={cn(BUBBLE, "self-start bg-destructive/10 text-sm break-words text-destructive")}
      >
        <p className="whitespace-pre-wrap">{message.content}</p>
        {onRetry && (
          <Button size="xs" variant="outline" onClick={onRetry} className="mt-2 text-foreground">
            <RotateCcw /> Try again
          </Button>
        )}
      </div>
    )
  }
  if (message.role === "user") {
    return (
      <div className={cn(BUBBLE, "self-end bg-primary text-primary-foreground")}>
        {message.imageDataUrl && (
          <img
            src={message.imageDataUrl}
            alt="Attached"
            className="mb-1.5 max-h-40 rounded-md object-contain"
          />
        )}
        {message.pageContentTitle && (
          <div className="mb-1.5 flex items-center gap-1 text-xs opacity-80">
            <FileText className="size-3 shrink-0" />
            <span className="truncate">{message.pageContentTitle}</span>
          </div>
        )}
        {message.quote && (
          <p className="mb-1.5 line-clamp-2 border-l-2 border-current/30 pl-2 text-xs opacity-70">
            {message.quote}
          </p>
        )}
        {/* Shown exactly as typed — it isn't markdown. */}
        <p className="text-sm break-words whitespace-pre-wrap">{message.content}</p>
      </div>
    )
  }
  return (
    <div className={cn(BUBBLE, "self-start bg-muted text-foreground")}>
      <Markdown content={message.content} />
      {message.truncated && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          This reply hit the length limit. Ask it to continue for the rest.
        </p>
      )}
      <div className="mt-1.5 -mb-0.5 -ml-1 flex flex-wrap items-center gap-1">
        {onInsert && <InsertButton onInsert={onInsert} />}
        <CopyButton text={message.content} />
        {getTranscript && (
          <OpenInProviderLink
            provider={provider}
            getTranscript={() => getTranscript(message.id)}
          />
        )}
      </div>
    </div>
  )
})

function LiveBubble({ live }: { live: LiveReply }) {
  if (live.text) {
    return (
      <div className={cn(BUBBLE, "self-start bg-muted text-foreground")}>
        <Markdown content={live.text} />
      </div>
    )
  }
  return (
    <div
      role="status"
      className="flex w-fit items-center gap-2 self-start rounded-xl bg-muted px-3 py-2.5"
    >
      <span className="flex gap-1" aria-hidden>
        {["-0.3s", "-0.15s", "0s"].map((delay) => (
          <span
            key={delay}
            style={{ animationDelay: delay }}
            className="size-1.5 animate-bounce rounded-full bg-muted-foreground"
          />
        ))}
      </span>
      <span className={live.status ? "text-xs text-muted-foreground" : "sr-only"}>
        {live.status ?? "Thinking…"}
      </span>
    </div>
  )
}

// How close to the bottom still counts as "following along".
const FOLLOW_DISTANCE = 80

export function MessageList({
  messages,
  live,
  provider,
  getInsert,
  getTranscript,
  onRetry,
  empty,
  className,
}: {
  messages: ChatMessage[]
  live: LiveReply | null
  provider: ProviderInfo
  /** Returns how to insert a reply into the page, if that's possible. */
  getInsert?: (message: ChatMessage) => (() => Promise<boolean>) | undefined
  getTranscript?: (uptoId: string) => string
  onRetry: () => void
  empty: React.ReactNode
  className?: string
}) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const isFollowing = useRef(true)

  // Sending always jumps to the newest message; while a reply streams in,
  // only keep up if the user hasn't scrolled away to read something.
  useEffect(() => {
    isFollowing.current = true
  }, [messages.length])
  useEffect(() => {
    const el = viewportRef.current
    if (el && isFollowing.current) el.scrollTop = el.scrollHeight
  }, [messages, live])

  return (
    // min-h-0 lets this shrink below its content height, so it scrolls
    // instead of overflowing its container.
    <div
      ref={viewportRef}
      onScroll={(e) => {
        const el = e.currentTarget
        isFollowing.current =
          el.scrollHeight - el.scrollTop - el.clientHeight < FOLLOW_DISTANCE
      }}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]"
    >
      {messages.length === 0 && !live ? (
        empty
      ) : (
        <div className={cn("flex flex-col gap-2.5 p-3", className)}>
          {messages.map((message, i) => (
            <Bubble
              key={message.id}
              message={message}
              provider={provider}
              onInsert={getInsert?.(message)}
              getTranscript={getTranscript}
              onRetry={i === messages.length - 1 && !live ? onRetry : undefined}
            />
          ))}
          {live && <LiveBubble live={live} />}
        </div>
      )}
    </div>
  )
}

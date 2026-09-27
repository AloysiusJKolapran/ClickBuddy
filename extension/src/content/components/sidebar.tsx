import { useEffect, useRef, useState } from "react"
import { GripVertical, Quote, SendHorizontal, Sparkles, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { ModelSelector } from "@/content/components/model-selector"
import { useDraggable } from "@/hooks/use-draggable"
import { useResizable } from "@/hooks/use-resizable"
import { mockFollowUpResponse, mockInitialResponse } from "@/lib/mock-responses"
import { PROVIDERS, type ChatMessage, type ProviderId, type QuickActionId } from "@/lib/types"
import { cn } from "@/lib/utils"

let messageId = 0
function nextId() {
  messageId += 1
  return `msg-${messageId}`
}

export function Sidebar({
  selectionText,
  initialAction,
  onClose,
}: {
  selectionText: string
  initialAction: QuickActionId
  onClose: () => void
}) {
  const [provider, setProvider] = useState<ProviderId>("anthropic")
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState("")
  const [isThinking, setIsThinking] = useState(true)
  const viewportRef = useRef<HTMLDivElement>(null)

  const { size, resizeHandleProps } = useResizable({ width: 380, height: 520 })
  const { position, dragHandleProps } = useDraggable(
    { x: window.innerWidth - size.width - 24, y: 96 },
    size
  )

  // Seed the conversation with a mocked reply to the quick action that opened the sidebar.
  useEffect(() => {
    const activeProvider = PROVIDERS.find((p) => p.id === provider)!
    const timer = window.setTimeout(() => {
      setMessages([
        {
          id: nextId(),
          role: "assistant",
          content: mockInitialResponse(initialAction, selectionText, activeProvider),
        },
      ])
      setIsThinking(false)
    }, 600)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    viewportRef.current?.scrollTo({ top: viewportRef.current.scrollHeight, behavior: "smooth" })
  }, [messages, isThinking])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [onClose])

  function handleSend() {
    const text = draft.trim()
    if (!text || isThinking) return

    setMessages((prev) => [...prev, { id: nextId(), role: "user", content: text }])
    setDraft("")
    setIsThinking(true)

    const activeProvider = PROVIDERS.find((p) => p.id === provider)!
    window.setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        { id: nextId(), role: "assistant", content: mockFollowUpResponse(activeProvider) },
      ])
      setIsThinking(false)
    }, 700)
  }

  return (
    <div
      className={cn(
        "fixed z-50 flex flex-col overflow-hidden rounded-xl",
        "bg-popover text-popover-foreground shadow-2xl ring-1 ring-foreground/10",
        "animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2 duration-150"
      )}
      style={{ left: position.x, top: position.y, width: size.width, height: size.height }}
      data-clickbuddy-ignore
    >
      {/* Header — also the drag handle */}
      <div
        className="flex cursor-grab items-center justify-between gap-2 px-3 py-2 active:cursor-grabbing"
        {...dragHandleProps}
      >
        <div className="flex items-center gap-1.5 font-medium">
          <Sparkles className="size-4 text-primary" />
          ClickBuddy
          <Badge variant="secondary" className="ml-0.5 font-normal">
            demo
          </Badge>
        </div>
        <div className="flex items-center gap-1">
          <ModelSelector value={provider} onChange={setProvider} />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      <Separator />

      {/* Pinned selection context */}
      <div className="flex items-start gap-2 px-3 py-2 text-xs text-muted-foreground">
        <Quote className="mt-0.5 size-3.5 shrink-0" />
        <p className="line-clamp-2">{selectionText}</p>
      </div>

      <Separator />

      {/* Conversation */}
      <ScrollArea className="flex-1">
        <div ref={viewportRef} className="flex flex-col gap-2.5 p-3">
          {messages.map((message) => (
            <div
              key={message.id}
              className={cn(
                "max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap",
                message.role === "assistant"
                  ? "self-start bg-muted text-foreground"
                  : "self-end bg-primary text-primary-foreground"
              )}
            >
              {message.content}
            </div>
          ))}
          {isThinking && (
            <div className="flex w-fit items-center gap-1 self-start rounded-lg bg-muted px-3 py-2">
              <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.3s]" />
              <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.15s]" />
              <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground" />
            </div>
          )}
        </div>
      </ScrollArea>

      <Separator />

      {/* Composer */}
      <div className="flex items-end gap-2 p-2.5">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault()
              handleSend()
            }
          }}
          placeholder="Ask a follow-up…"
          className="max-h-24 min-h-9 resize-none text-sm"
          rows={1}
        />
        <Button
          size="icon"
          aria-label="Send"
          disabled={!draft.trim() || isThinking}
          onClick={handleSend}
        >
          <SendHorizontal className="size-4" />
        </Button>
      </div>

      {/* Resize handle */}
      <div
        className="absolute right-0 bottom-0 flex size-4 cursor-nwse-resize items-end justify-end text-muted-foreground/50"
        {...resizeHandleProps}
      >
        <GripVertical className="size-3.5 rotate-45" />
      </div>
    </div>
  )
}

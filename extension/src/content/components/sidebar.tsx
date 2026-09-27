import { useCallback, useEffect, useRef, useState } from "react"
import { GripVertical, Quote, SendHorizontal, Sparkles, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { ModelSelector } from "@/content/components/model-selector"
import { SignInPrompt } from "@/content/components/sign-in-prompt"
import { useDraggable } from "@/hooks/use-draggable"
import { useResizable } from "@/hooks/use-resizable"
import { checkProviderAuth } from "@/lib/auth"
import { mockFollowUpResponse, mockInitialResponse } from "@/lib/mock-responses"
import { PROVIDERS, type ChatMessage, type ProviderId, type QuickActionId } from "@/lib/types"
import { cn } from "@/lib/utils"

let messageId = 0
function nextId() {
  messageId += 1
  return `msg-${messageId}`
}

const DEFAULT_SIZE = { width: 380, height: 520 }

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
  const [authStatus, setAuthStatus] = useState<"checking" | "signed-in" | "signed-out">(
    "checking"
  )
  const [authMap, setAuthMap] = useState<Partial<Record<ProviderId, boolean>>>({})
  const hasSeededRef = useRef(false)
  const viewportRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const { getSize, resizeHandleProps } = useResizable(containerRef, DEFAULT_SIZE)
  const { getPosition, reclamp, dragHandleProps } = useDraggable(
    containerRef,
    { x: window.innerWidth - DEFAULT_SIZE.width - 24, y: 96 },
    getSize
  )

  // Keep the sidebar on-screen if the browser window is resized.
  useEffect(() => {
    window.addEventListener("resize", reclamp)
    return () => window.removeEventListener("resize", reclamp)
  }, [reclamp])

  const runAuthCheck = useCallback((targetProvider: ProviderId) => {
    setAuthStatus("checking")
    checkProviderAuth(targetProvider).then((signedIn) => {
      setAuthStatus(signedIn ? "signed-in" : "signed-out")
      setAuthMap((prev) => ({ ...prev, [targetProvider]: signedIn }))
    })
  }, [])

  // Check the active provider whenever it changes (including on mount).
  useEffect(() => {
    runAuthCheck(provider)
  }, [provider, runAuthCheck])

  // Best-effort status dots for every provider in the dropdown, checked once.
  useEffect(() => {
    for (const p of PROVIDERS) {
      if (p.id === provider) continue
      checkProviderAuth(p.id).then((signedIn) => {
        setAuthMap((prev) => ({ ...prev, [p.id]: signedIn }))
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Seed the conversation with a mocked reply to the quick action that opened
  // the sidebar — but only once we've confirmed a session, and only once ever.
  useEffect(() => {
    if (authStatus !== "signed-in" || hasSeededRef.current) return
    hasSeededRef.current = true

    const activeProvider = PROVIDERS.find((p) => p.id === provider)!
    setIsThinking(true)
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
  }, [authStatus, provider, initialAction, selectionText])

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
    if (!text || isThinking || authStatus !== "signed-in") return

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

  const activeProvider = PROVIDERS.find((p) => p.id === provider)!

  return (
    <div
      ref={containerRef}
      className={cn(
        "fixed z-50 flex flex-col overflow-hidden rounded-xl",
        "bg-popover text-popover-foreground shadow-2xl ring-1 ring-foreground/10",
        "animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2 duration-150"
      )}
      style={{
        // Read from the refs (not React state) so a re-render caused by
        // unrelated state (typing, new messages, …) reflects wherever the
        // sidebar currently is/was resized to, instead of snapping back.
        left: getPosition().x,
        top: getPosition().y,
        width: getSize().width,
        height: getSize().height,
      }}
      data-clickbuddy-ignore
    >
      {/* Header — the title area is the drag handle; it's a sibling of the
          controls, not an ancestor, so dragging can never swallow their clicks. */}
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <div
          className="flex flex-1 cursor-grab items-center gap-1.5 self-stretch font-medium active:cursor-grabbing"
          {...dragHandleProps}
        >
          <Sparkles className="size-4 text-primary" />
          ClickBuddy
          <Badge variant="secondary" className="ml-0.5 font-normal">
            demo
          </Badge>
        </div>
        <div className="flex items-center gap-1">
          <ModelSelector value={provider} onChange={setProvider} authStatus={authMap} />
          <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose}>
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

      {authStatus !== "signed-in" ? (
        <SignInPrompt
          provider={activeProvider}
          checking={authStatus === "checking"}
          onRetry={() => runAuthCheck(provider)}
        />
      ) : (
        <>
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
        </>
      )}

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

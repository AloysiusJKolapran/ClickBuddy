import { useCallback, useEffect, useRef, useState } from "react"
import { GripVertical, Quote, SendHorizontal, Sparkles, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { ModelSelector } from "@/content/components/model-selector"
import { ConnectProviderPrompt } from "@/content/components/connect-provider-prompt"
import { useDraggable } from "@/hooks/use-draggable"
import { useResizable } from "@/hooks/use-resizable"
import { generateReply } from "@/lib/messaging"
import { getProviderSettings, onProviderSettingsChanged } from "@/lib/settings"
import { actionInstruction, buildSystemPrompt } from "@/lib/prompts"
import {
  PROVIDERS,
  QUICK_ACTIONS,
  type ApiChatMessage,
  type ChatMessage,
  type ProviderId,
  type QuickActionId,
} from "@/lib/types"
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
  const [isThinking, setIsThinking] = useState(false)
  const [connectedMap, setConnectedMap] = useState<Partial<Record<ProviderId, boolean>>>({})
  const [modelLabelMap, setModelLabelMap] = useState<Partial<Record<ProviderId, string>>>({})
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

  // Track which providers have a saved API key — live, so saving a key from
  // the Settings page (a different tab) updates an already-open sidebar.
  useEffect(() => {
    function apply(settings: Awaited<ReturnType<typeof getProviderSettings>>) {
      setConnectedMap(
        Object.fromEntries(PROVIDERS.map((p) => [p.id, Boolean(settings[p.id]?.apiKey)]))
      )
      setModelLabelMap(
        Object.fromEntries(
          PROVIDERS.map((p) => [p.id, settings[p.id]?.model]).filter(([, m]) => m)
        )
      )
    }
    let cancelled = false
    getProviderSettings().then((settings) => {
      if (!cancelled) apply(settings)
    })
    const unsubscribe = onProviderSettingsChanged(apply)
    return () => {
      cancelled = true
      unsubscribe()
    }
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

  const isConnected = Boolean(connectedMap[provider])

  const runGenerate = useCallback(
    (userPrompt: string, history: ApiChatMessage[]) => {
      setIsThinking(true)
      generateReply({
        provider,
        systemPrompt: buildSystemPrompt(selectionText),
        history,
        userPrompt,
      }).then((response) => {
        setMessages((prev) => [
          ...prev,
          response.ok
            ? { id: nextId(), role: "assistant", content: response.text }
            : { id: nextId(), role: "error", content: response.error },
        ])
        setIsThinking(false)
      })
    },
    [provider, selectionText]
  )

  // Run the quick action that opened the sidebar — once we've confirmed a
  // key is connected, and only once ever.
  useEffect(() => {
    if (!isConnected || hasSeededRef.current) return
    hasSeededRef.current = true
    const actionLabel = QUICK_ACTIONS.find((a) => a.id === initialAction)!.label
    setMessages([{ id: nextId(), role: "user", content: actionLabel }])
    runGenerate(actionInstruction(initialAction), [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected])

  function handleSend() {
    const text = draft.trim()
    if (!text || isThinking || !isConnected) return

    const history: ApiChatMessage[] = messages
      .filter((m): m is ChatMessage & { role: "user" | "assistant" } => m.role !== "error")
      .map((m) => ({ role: m.role, content: m.content }))

    setMessages((prev) => [...prev, { id: nextId(), role: "user", content: text }])
    setDraft("")
    runGenerate(text, history)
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
        // Position via transform (compositor-only, no layout recalc); size
        // still needs real width/height since it affects child layout.
        // Both read from refs (not React state) so a re-render caused by
        // unrelated state (typing, new messages, …) reflects wherever the
        // sidebar currently is/was resized to, instead of snapping back.
        left: 0,
        top: 0,
        transform: `translate(${getPosition().x}px, ${getPosition().y}px)`,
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
        </div>
        <div className="flex items-center gap-1">
          <ModelSelector
            value={provider}
            onChange={setProvider}
            connected={connectedMap}
            modelLabels={modelLabelMap}
          />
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

      {!isConnected ? (
        <ConnectProviderPrompt provider={activeProvider} />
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
                    message.role === "assistant" && "self-start bg-muted text-foreground",
                    message.role === "user" && "self-end bg-primary text-primary-foreground",
                    message.role === "error" &&
                      "self-start bg-destructive/10 text-destructive"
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

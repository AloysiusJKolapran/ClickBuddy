import { useCallback, useEffect, useRef, useState } from "react"
import {
  Check,
  ExternalLink,
  FileText,
  GripVertical,
  ImagePlus,
  MessageSquarePlus,
  Minus,
  Quote,
  Replace,
  Settings,
  SendHorizontal,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Separator } from "@/components/ui/separator"
import { ModelSelector } from "@/content/components/model-selector"
import { ConnectProviderPrompt } from "@/content/components/connect-provider-prompt"
import { Markdown } from "@/content/components/markdown"
import {
  defaultCornerFrame,
  useWindowFrame,
  NORMAL_MIN_SIZE,
  type Frame,
  type ResizeDirection,
} from "@/hooks/use-window-frame"
import { clearPageHighlight, locateOnPage } from "@/content/locate-on-page"
import { extractPageContent, type PageContent } from "@/content/read-page"
import { generateReply, getTabId, openHomePage, openOptionsPage } from "@/lib/messaging"
import { fileToImageAttachment, imageFromClipboard } from "@/lib/image"
import { getPreferences } from "@/lib/preferences"
import { BRAND_ICON_URL } from "@/lib/brand"
import {
  getProviderLastUsed,
  getProviderSettings,
  markProviderUsed,
  onProviderSettingsChanged,
  pickDefaultProvider,
} from "@/lib/settings"
import {
  archiveAndClearTabChat,
  getPageChat,
  savePageChat,
  tabScopedKey,
} from "@/lib/page-chats"
import { buildSystemPrompt } from "@/lib/prompts"
import { type PromptDef } from "@/lib/quick-actions"
import {
  PROVIDERS,
  type ApiChatMessage,
  type ChatMessage,
  type ImageAttachment,
  type ProviderId,
} from "@/lib/types"
import { cn } from "@/lib/utils"

let messageId = 0
function nextId() {
  messageId += 1
  return `msg-${messageId}`
}

function toApiHistory(messages: ChatMessage[]): ApiChatMessage[] {
  return messages
    .filter((m): m is ChatMessage & { role: "user" | "assistant" } =>
      m.role === "user" || m.role === "assistant"
    )
    .map((m) => ({ role: m.role, content: m.content }))
}

// Page content rides along in the *prompt text* itself, not a dedicated API
// field (unlike images) — none of these providers have a "document" content
// part, so plain text-stuffing is the actually-portable way to hand over
// extracted page content across all three. One-shot like images: it's
// folded into this one outgoing message, never replayed via `history`.
function withPageContent(text: string, pageContent: PageContent | null): string {
  if (!pageContent) return text
  return `Page content ("${pageContent.title}", ~${pageContent.wordCount} words):\n"""${pageContent.text}"""\n\n${text}`
}

const DEFAULT_SIZE = { width: 380, height: 520 }
const PILL_SIZE = 48

const RESIZE_HANDLES: { direction: ResizeDirection; className: string; cursor: string }[] = [
  { direction: "n", className: "inset-x-3 top-0 h-1.5 w-auto", cursor: "cursor-ns-resize" },
  { direction: "s", className: "inset-x-3 bottom-0 h-1.5 w-auto", cursor: "cursor-ns-resize" },
  { direction: "w", className: "inset-y-3 left-0 h-auto w-1.5", cursor: "cursor-ew-resize" },
  { direction: "e", className: "inset-y-3 right-0 h-auto w-1.5", cursor: "cursor-ew-resize" },
  { direction: "nw", className: "left-0 top-0 size-3", cursor: "cursor-nwse-resize" },
  { direction: "ne", className: "right-0 top-0 size-3", cursor: "cursor-nesw-resize" },
  { direction: "sw", className: "left-0 bottom-0 size-3", cursor: "cursor-nesw-resize" },
]

export function Sidebar({
  selectionText,
  selectionRange,
  initialAction,
  autoReadPage,
  onClose,
}: {
  selectionText: string
  selectionRange: Range | null
  initialAction: PromptDef
  autoReadPage?: boolean
  onClose: () => void
}) {
  const [provider, setProvider] = useState<ProviderId>("anthropic")
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [activeSelectionText, setActiveSelectionText] = useState<string | undefined>(
    selectionText
  )
  const [draft, setDraft] = useState("")
  const [attachedImage, setAttachedImage] = useState<ImageAttachment | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const [attachedPageContent, setAttachedPageContent] = useState<PageContent | null>(null)
  const [pageContentError, setPageContentError] = useState<string | null>(null)
  const [copiedContextId, setCopiedContextId] = useState<string | null>(null)
  const [insertedId, setInsertedId] = useState<string | null>(null)
  const [insertError, setInsertError] = useState<string | null>(null)
  const [isThinking, setIsThinking] = useState(false)
  const [connectedMap, setConnectedMap] = useState<Partial<Record<ProviderId, boolean>>>({})
  const [modelLabelMap, setModelLabelMap] = useState<Partial<Record<ProviderId, string>>>({})
  const [currentModel, setCurrentModel] = useState<string | undefined>()
  const [isRestored, setIsRestored] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const hasSeededRef = useRef(false)
  const preMinimizeFrameRef = useRef<Frame | null>(null)
  const pillDragStartRef = useRef<{ x: number; y: number } | null>(null)
  const pillHasMovedRef = useRef(false)
  const pageUrlRef = useRef(window.location.href)
  // Falls back to a shared "unknown" bucket if the tab id can't be
  // determined (should be rare) — degrades to the old URL-only scoping
  // rather than failing outright.
  const tabIdRef = useRef<number | string>("unknown")
  const viewportRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { getFrame, setFrame, reclamp, moveHandleProps, resizeHandleProps } = useWindowFrame(
    containerRef,
    defaultCornerFrame(DEFAULT_SIZE)
  )

  // Keep the sidebar on-screen if the browser window is resized.
  useEffect(() => {
    window.addEventListener("resize", reclamp)
    return () => window.removeEventListener("resize", reclamp)
  }, [reclamp])

  // The default corner is a layout *preference* (Home page → Settings), so
  // it can't be known synchronously at the very first render — applied here
  // instead, before there's been any chance for the user to have dragged
  // the widget themselves.
  useEffect(() => {
    getPreferences().then((prefs) => {
      setFrame(defaultCornerFrame(getFrame(), prefs.defaultCorner))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function toggleMinimize() {
    if (isMinimized) {
      // Restore at wherever the pill currently is (it may have been
      // dragged), keeping the size remembered from before minimizing.
      const pillFrame = getFrame()
      const restoreSize = preMinimizeFrameRef.current ?? DEFAULT_SIZE
      setFrame(
        { x: pillFrame.x, y: pillFrame.y, width: restoreSize.width, height: restoreSize.height },
        { minSize: NORMAL_MIN_SIZE }
      )
    } else {
      preMinimizeFrameRef.current = getFrame()
      const current = getFrame()
      setFrame(
        {
          x: current.x + current.width - PILL_SIZE,
          y: current.y + current.height - PILL_SIZE,
          width: PILL_SIZE,
          height: PILL_SIZE,
        },
        { minSize: { width: PILL_SIZE, height: PILL_SIZE } }
      )
    }
    setIsMinimized((prev) => !prev)
  }

  function handleNewChat() {
    // Same as Close: the conversation isn't lost, just archived — reachable
    // later from the Home page instead of sitting in this now-cleared slot.
    void archiveAndClearTabChat(tabIdRef.current, pageUrlRef.current)
    clearPageHighlight()
    setMessages([])
    setActiveSelectionText(undefined)
    setDraft("")
    setAttachedImage(null)
    setImageError(null)
    setAttachedPageContent(null)
    setPageContentError(null)
  }

  function handleReadPage() {
    setPageContentError(null)
    const content = extractPageContent()
    if (!content) {
      setPageContentError("Couldn't extract readable content from this page.")
      return
    }
    setAttachedPageContent(content)
  }

  // None of these providers' web apps support prefilling their chat box via
  // URL — so instead of a link that silently does nothing useful once it
  // opens, copy the conversation so far to the clipboard for a paste.
  function handleOpenInProvider(uptoMessageId: string) {
    const cutoff = messages.findIndex((m) => m.id === uptoMessageId)
    const included = cutoff === -1 ? messages : messages.slice(0, cutoff + 1)
    const lines: string[] = []
    if (activeSelectionText) {
      lines.push(`Context from the page:\n"${activeSelectionText}"`, "")
    }
    for (const m of included) {
      if (m.role === "user") lines.push(`Me: ${m.content}`)
      else if (m.role === "assistant") lines.push(`Assistant: ${m.content}`)
    }
    navigator.clipboard
      .writeText(lines.join("\n"))
      .then(() => {
        setCopiedContextId(uptoMessageId)
        window.setTimeout(() => setCopiedContextId((id) => (id === uptoMessageId ? null : id)), 2000)
      })
      .catch(() => {})
  }

  // Replaces the original page selection with the AI's rewritten text —
  // only offered on replies from "insertable" quick actions (rewrite/fix/
  // draft prompts, see quick-actions.ts). Operates on the live Range, which
  // still points at the real DOM nodes even though it's a clone (cloning a
  // Range copies its boundary points, not the underlying nodes).
  function handleInsert(messageId: string, text: string) {
    if (!selectionRange) return
    try {
      selectionRange.deleteContents()
      selectionRange.insertNode(document.createTextNode(text))
      setInsertedId(messageId)
      setInsertError(null)
    } catch {
      setInsertError("Couldn't insert — the original text may have changed on the page.")
    }
  }

  async function handleAttachFile(file: File | null | undefined) {
    if (!file) return
    setImageError(null)
    try {
      setAttachedImage(await fileToImageAttachment(file))
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Couldn't attach that image.")
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const file = imageFromClipboard(e.clipboardData.items)
    if (!file) return
    e.preventDefault()
    void handleAttachFile(file)
  }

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

  // Decide the starting provider and restore this page's own conversation.
  // Priority: this page's last provider (if it's still connected) > the most
  // recently used provider that's still connected > the first connected
  // provider. Gates the seeding effect below so the new quick action appends
  // to real history instead of racing it.
  useEffect(() => {
    let cancelled = false
    Promise.all([
      getProviderSettings(),
      getTabId(),
      getProviderLastUsed(),
    ]).then(async ([settings, tabId, lastUsed]) => {
      if (cancelled) return
      if (tabId !== undefined) tabIdRef.current = tabId
      const pageChat = await getPageChat(tabIdRef.current, pageUrlRef.current)
      if (cancelled) return
      const connected = Object.fromEntries(
        PROVIDERS.map((p) => [p.id, Boolean(settings[p.id]?.apiKey)])
      ) as Partial<Record<ProviderId, boolean>>

      if (pageChat) setMessages(pageChat.messages)

      const pageProviderStillConnected = pageChat && connected[pageChat.provider]
      const fallback = pickDefaultProvider(connected, lastUsed)
      setProvider(
        pageProviderStillConnected ? pageChat.provider : (fallback ?? PROVIDERS[0].id)
      )
      setIsRestored(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // Persist this page's conversation (and this provider's "last used" mark)
  // whenever either changes, so reopening the sidebar here continues it.
  useEffect(() => {
    if (!isRestored) return
    savePageChat(tabIdRef.current, pageUrlRef.current, document.title || pageUrlRef.current, {
      provider,
      messages,
    })
    markProviderUsed(provider)
  }, [isRestored, provider, messages])

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" })
  }, [messages, isThinking])

  // Close always ends the session for good — the next open on this page (a
  // new selection, "Ask ClickBuddy", whatever) starts fresh instead of
  // restoring what's being closed. The conversation isn't lost, just moved:
  // it's archived under its own id, visible from the ClickBuddy Home page.
  function handleClose() {
    void archiveAndClearTabChat(tabIdRef.current, pageUrlRef.current)
    onClose()
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") handleClose()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose])

  // Stop highlighting the page passage once the sidebar itself goes away.
  useEffect(() => clearPageHighlight, [])

  const isConnected = Boolean(connectedMap[provider])

  const runGenerate = useCallback(
    (
      userPrompt: string,
      history: ApiChatMessage[],
      image?: ImageAttachment,
      opts?: { insertable?: boolean }
    ) => {
      setIsThinking(true)
      generateReply({
        provider,
        systemPrompt: buildSystemPrompt(activeSelectionText),
        history,
        userPrompt,
        image: image ? { mimeType: image.mimeType, base64: image.base64 } : undefined,
      }).then((response) => {
        if (!response.ok) {
          setMessages((prev) => [...prev, { id: nextId(), role: "error", content: response.error }])
          setIsThinking(false)
          return
        }
        setCurrentModel(response.modelUsed)
        setMessages((prev) => {
          const next = [...prev]
          if (response.fellBackFrom) {
            next.push({
              id: nextId(),
              role: "system",
              content: `${response.fellBackFrom} was busy — switched to ${response.modelUsed}.`,
            })
          }
          next.push({
            id: nextId(),
            role: "assistant",
            content: response.text,
            insertable: opts?.insertable,
          })
          return next
        })
        setIsThinking(false)
      })
      .catch((err: unknown) => {
        // Belt-and-suspenders: generateReply() is designed to never reject,
        // but if something upstream ever does throw, don't leave the "…"
        // indicator spinning forever with nothing else on screen.
        setMessages((prev) => [
          ...prev,
          {
            id: nextId(),
            role: "error",
            content: err instanceof Error ? err.message : "Something went wrong.",
          },
        ])
        setIsThinking(false)
      })
    },
    [provider, activeSelectionText]
  )

  // Run the quick action that opened the sidebar — once we've restored any
  // existing history for this page and confirmed a key is connected, and
  // only once ever (it appends to whatever was restored, it doesn't replace it).
  // "ask" is special: it opens straight to an empty, focused composer instead
  // of running a canned instruction — the whole point is a free-form question.
  useEffect(() => {
    if (!isConnected || !isRestored || hasSeededRef.current) return
    hasSeededRef.current = true
    if (initialAction.instruction === null) {
      if (autoReadPage) {
        const content = extractPageContent()
        if (!content) {
          setMessages((prev) => [
            ...prev,
            {
              id: nextId(),
              role: "error",
              content: "Couldn't extract readable content from this page.",
            },
          ])
          return
        }
        setMessages((prev) => [
          ...prev,
          {
            id: nextId(),
            role: "user",
            content: "Summarize this page.",
            pageContentTitle: content.title,
          },
        ])
        runGenerate(
          withPageContent("Summarize this page into key points.", content),
          toApiHistory(messages)
        )
        return
      }
      textareaRef.current?.focus()
      return
    }
    const priorHistory = toApiHistory(messages)
    setMessages((prev) => [...prev, { id: nextId(), role: "user", content: initialAction.label }])
    runGenerate(initialAction.instruction, priorHistory, undefined, {
      insertable: initialAction.insertable,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected, isRestored])

  function handleSend() {
    const text = draft.trim()
    if ((!text && !attachedImage && !attachedPageContent) || isThinking || !isConnected) return

    const history = toApiHistory(messages)
    const image = attachedImage
    const pageContent = attachedPageContent
    const displayText = text || (pageContent ? "Summarize this page." : "(sent an image)")
    setMessages((prev) => [
      ...prev,
      {
        id: nextId(),
        role: "user",
        content: displayText,
        imageDataUrl: image?.dataUrl,
        pageContentTitle: pageContent?.title,
      },
    ])
    setDraft("")
    setAttachedImage(null)
    setAttachedPageContent(null)
    const fallbackText = pageContent ? "Summarize this page into key points." : "Describe or analyze this image."
    runGenerate(withPageContent(text || fallbackText, pageContent), history, image ?? undefined)
  }

  const activeProvider = PROVIDERS.find((p) => p.id === provider)!
  const displayModel = currentModel ?? modelLabelMap[provider] ?? activeProvider.model
  const frame = getFrame()

  // Minimized: the conversation and position/size memory all stay alive in
  // this same component (just a small draggable restore bubble instead of
  // the full window) — unlike Close, which actually ends the session.
  if (isMinimized) {
    const handlePillPointerDown = (e: React.PointerEvent<HTMLElement>) => {
      pillDragStartRef.current = { x: e.clientX, y: e.clientY }
      pillHasMovedRef.current = false
      moveHandleProps.onPointerDown(e)
    }
    const handlePillPointerMove = (e: React.PointerEvent<HTMLElement>) => {
      const start = pillDragStartRef.current
      if (!start) return
      // Don't move the pill at all until the pointer has actually traveled
      // past a small threshold — forwarding every pointermove unconditionally
      // (as a plain drag handle does) nudges the frame by a pixel or two on
      // every single click, since a "stationary" click is never perfectly
      // zero-movement. That's what made the pill look like it was drifting.
      if (!pillHasMovedRef.current) {
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return
        pillHasMovedRef.current = true
      }
      moveHandleProps.onPointerMove(e)
    }
    const handlePillPointerUp = (e: React.PointerEvent<HTMLElement>) => {
      const wasDrag = pillHasMovedRef.current
      pillDragStartRef.current = null
      pillHasMovedRef.current = false
      moveHandleProps.onPointerUp(e)
      if (!wasDrag) toggleMinimize()
    }
    const handlePillPointerCancel = (e: React.PointerEvent<HTMLElement>) => {
      pillDragStartRef.current = null
      pillHasMovedRef.current = false
      moveHandleProps.onPointerCancel(e)
    }

    return (
      <div
        ref={containerRef}
        role="button"
        tabIndex={0}
        aria-label="Restore ClickBuddy"
        title="Drag to move, click to restore"
        onPointerDown={handlePillPointerDown}
        onPointerMove={handlePillPointerMove}
        onPointerUp={handlePillPointerUp}
        onPointerCancel={handlePillPointerCancel}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && toggleMinimize()}
        className={cn(
          "fixed z-50 flex cursor-grab items-center justify-center rounded-full active:cursor-grabbing",
          "bg-primary text-primary-foreground shadow-2xl ring-1 ring-foreground/10",
          // No transition on this element — its position is driven by direct
          // style writes every animation frame while dragging (see
          // useWindowFrame). A CSS transition on `transform` would keep
          // interpolating each of those writes, making the pill visibly lag
          // and rubber-band behind the pointer instead of tracking it 1:1.
          "animate-in fade-in-0 zoom-in-95"
        )}
        style={{
          left: 0,
          top: 0,
          transform: `translate(${frame.x}px, ${frame.y}px)`,
          width: frame.width,
          height: frame.height,
          touchAction: "none",
        }}
        data-clickbuddy-ignore
      >
        <img src={BRAND_ICON_URL} alt="" className="size-7 rounded-full" draggable={false} />
      </div>
    )
  }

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
        // Both read from the ref (not React state) so a re-render caused by
        // unrelated state (typing, new messages, …) reflects wherever the
        // sidebar currently is/was resized to, instead of snapping back.
        left: 0,
        top: 0,
        transform: `translate(${frame.x}px, ${frame.y}px)`,
        width: frame.width,
        height: frame.height,
      }}
      data-clickbuddy-ignore
    >
      {/* Header — the title area is the drag handle; it's a sibling of the
          controls, not an ancestor, so dragging can never swallow their clicks. */}
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => openHomePage(tabScopedKey(tabIdRef.current, pageUrlRef.current))}
          title="Open ClickBuddy Home — full chat history and a normal chat, in its own tab"
          className="flex shrink-0 items-center"
        >
          <img src={BRAND_ICON_URL} alt="ClickBuddy Home" className="size-4" draggable={false} />
        </button>
        <div
          className="flex min-w-0 flex-1 cursor-grab items-center self-stretch font-medium active:cursor-grabbing"
          {...moveHandleProps}
        >
          <span className="truncate">ClickBuddy</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ModelSelector
            value={provider}
            onChange={setProvider}
            connected={connectedMap}
            modelLabels={modelLabelMap}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Settings"
            title="Settings"
            onClick={openOptionsPage}
          >
            <Settings className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Minimize"
            title="Minimize (keeps this chat — drag or click the bubble to bring it back)"
            onClick={toggleMinimize}
          >
            <Minus className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close"
            title="Close — ends this chat; find it later from the ClickBuddy Home page"
            onClick={handleClose}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      {/* Model name, always visible up top — updates live if a fallback happens */}
      <div className="flex items-center justify-between gap-1.5 px-3 pb-2">
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className={cn("size-1.5 rounded-full", activeProvider.dotClassName)} />
          Using {displayModel}
        </span>
        <button
          type="button"
          onClick={handleNewChat}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          title="Start a new chat about something else"
        >
          <MessageSquarePlus className="size-3.5" />
          New chat
        </button>
      </div>

      <Separator />

      {/* Pinned selection context — hover to see the full passage and to
          highlight/scroll to it on the page, so it's obvious what this
          conversation is about. */}
      {activeSelectionText && (
        <>
          <div
            className="group flex items-start gap-2 px-3 py-2 text-xs text-muted-foreground"
            onMouseEnter={() => selectionRange && locateOnPage(selectionRange)}
            onMouseLeave={clearPageHighlight}
          >
            <Quote className="mt-0.5 size-3.5 shrink-0" />
            <p className="line-clamp-2 group-hover:line-clamp-none">{activeSelectionText}</p>
          </div>
          <Separator />
        </>
      )}

      {!isConnected ? (
        <ConnectProviderPrompt provider={activeProvider} />
      ) : (
        <>
          {/* Conversation — min-h-0 is load-bearing: without it, a flex-1
              scroll child refuses to shrink below its content height, so it
              overflows the fixed-height sidebar (which clips via
              overflow-hidden) instead of actually scrolling. */}
          <div
            ref={viewportRef}
            className={cn(
              "min-h-0 flex-1 overflow-y-auto",
              "[&::-webkit-scrollbar]:w-1.5",
              "[&::-webkit-scrollbar-track]:bg-transparent",
              "[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border"
            )}
          >
            <div className="flex flex-col gap-2.5 p-3">
              {messages.length === 0 && (
                <p className="self-center pt-6 text-xs text-muted-foreground">
                  Ask anything — no page selection needed.
                </p>
              )}
              {messages.map((message) =>
                message.role === "system" ? (
                  <div
                    key={message.id}
                    className="self-center rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground"
                  >
                    {message.content}
                  </div>
                ) : message.role === "error" ? (
                  <div
                    key={message.id}
                    className="max-w-[min(85%,30rem)] self-start rounded-lg bg-destructive/10 px-3 py-2 text-sm whitespace-pre-wrap text-destructive"
                  >
                    {message.content}
                  </div>
                ) : (
                  <div
                    key={message.id}
                    className={cn(
                      // Capped at 30rem too: at 85% alone, an expanded
                      // (near-fullscreen) sidebar would stretch bubbles into
                      // uncomfortably wide walls of text.
                      "max-w-[min(85%,30rem)] rounded-lg px-3 py-2",
                      message.role === "assistant"
                        ? "self-start bg-muted text-foreground"
                        : "self-end bg-primary text-primary-foreground"
                    )}
                  >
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
                    <Markdown content={message.content} />
                    {message.role === "assistant" && message.insertable && (
                      <>
                        <Button
                          size="xs"
                          variant="secondary"
                          disabled={!selectionRange || insertedId === message.id}
                          onClick={() => handleInsert(message.id, message.content)}
                          className="mt-1.5"
                          title="Replace the text you selected on the page with this"
                        >
                          {insertedId === message.id ? (
                            <>
                              <Check className="size-3" /> Inserted
                            </>
                          ) : (
                            <>
                              <Replace className="size-3" /> Insert
                            </>
                          )}
                        </Button>
                        {insertError && insertedId !== message.id && (
                          <p className="mt-1 text-[11px] text-destructive">{insertError}</p>
                        )}
                      </>
                    )}
                    {message.role === "assistant" && (
                      <a
                        href={activeProvider.webAppUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleOpenInProvider(message.id)}
                        className="mt-1.5 flex w-fit items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                        title={`Copies this conversation to your clipboard and opens ${activeProvider.label}'s own web app in a new tab (a separate system from this API-based chat — not a live continuation of it, so paste the copied context in once you're there)`}
                      >
                        {copiedContextId === message.id ? (
                          "Context copied — paste it in"
                        ) : (
                          <>
                            Open in {activeProvider.label} <ExternalLink className="size-3" />
                          </>
                        )}
                      </a>
                    )}
                  </div>
                )
              )}
              {isThinking && (
                <div className="flex w-fit items-center gap-1 self-start rounded-lg bg-muted px-3 py-2">
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.3s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.15s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground" />
                </div>
              )}
            </div>
          </div>

          <Separator />

          {imageError && <p className="px-2.5 pt-2 text-xs text-destructive">{imageError}</p>}
          {pageContentError && (
            <p className="px-2.5 pt-2 text-xs text-destructive">{pageContentError}</p>
          )}

          {attachedImage && (
            <div className="flex items-center gap-2 px-2.5 pt-2">
              <img
                src={attachedImage.dataUrl}
                alt="Attached"
                className="size-10 rounded-md object-cover ring-1 ring-foreground/10"
              />
              <span className="text-xs text-muted-foreground">Image attached</span>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Remove attached image"
                onClick={() => setAttachedImage(null)}
              >
                <X className="size-3.5" />
              </Button>
            </div>
          )}

          {attachedPageContent && (
            <div className="flex items-center gap-2 px-2.5 pt-2">
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate text-xs text-muted-foreground">
                {attachedPageContent.title} (~{attachedPageContent.wordCount} words)
              </span>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Remove attached page"
                onClick={() => setAttachedPageContent(null)}
              >
                <X className="size-3.5" />
              </Button>
            </div>
          )}

          {/* Composer */}
          <div className="flex items-end gap-2 p-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleAttachFile(e.target.files?.[0])
                e.target.value = ""
              }}
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Attach image or screenshot"
              title="Attach an image (or just paste a screenshot)"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Read entire page"
              title={
                attachedPageContent
                  ? "Page attached — double-click to remove"
                  : "Attach this page's content so you can ask about it"
              }
              onClick={handleReadPage}
              onDoubleClick={() => setAttachedPageContent(null)}
              className="relative"
            >
              <FileText className="size-4" />
              {attachedPageContent && (
                <span className="absolute top-1 right-1 size-1.5 rounded-full bg-muted-foreground" />
              )}
            </Button>
            <Textarea
              ref={textareaRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  handleSend()
                }
              }}
              placeholder="Ask a follow-up, or paste a screenshot…"
              className="max-h-24 min-h-9 resize-none text-sm"
              rows={1}
            />
            <Button
              size="icon"
              aria-label="Send"
              disabled={(!draft.trim() && !attachedImage && !attachedPageContent) || isThinking}
              onClick={handleSend}
            >
              <SendHorizontal className="size-4" />
            </Button>
          </div>
        </>
      )}

      {/* Resize handles — all 4 edges + 3 corners here, the 4th (bottom-right)
          rendered separately below as the larger, visible grip. */}
      {RESIZE_HANDLES.map(({ direction, className, cursor }) => (
        <div
          key={direction}
          className={cn("absolute", className, cursor)}
          {...resizeHandleProps(direction)}
        />
      ))}
      <div
        className={cn(
          "absolute right-0 bottom-0 flex size-5 cursor-nwse-resize items-end justify-end rounded-tl-md",
          "text-muted-foreground/50 hover:bg-muted hover:text-muted-foreground"
        )}
        title="Drag to resize"
        {...resizeHandleProps("se")}
      >
        <GripVertical className="size-4 rotate-45" />
      </div>
    </div>
  )
}

import { useCallback, useEffect, useRef, useState } from "react"
import {
  FileText,
  GripVertical,
  MessageSquarePlus,
  Minus,
  Quote,
  Settings,
  X,
} from "lucide-react"
import { AttachmentRow, Composer } from "@/components/chat/composer"
import { MessageList } from "@/components/chat/message-list"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import type { Session } from "@/content/App"
import { ConnectProviderPrompt } from "@/content/components/connect-provider-prompt"
import { ModelSelector } from "@/content/components/model-selector"
import { clearPageHighlight, locateOnPage } from "@/content/locate-on-page"
import { extractPageContent, type PageContent } from "@/content/read-page"
import { useChat } from "@/hooks/use-chat"
import { connectedProviders, useProviders } from "@/hooks/use-providers"
import {
  defaultCornerFrame,
  NORMAL_MIN_SIZE,
  useWindowFrame,
  type Size,
} from "@/hooks/use-window-frame"
import { BRAND_ICON_URL } from "@/lib/brand"
import { getTabId, openHomePage, openOptionsPage } from "@/lib/messaging"
import { archiveTabChat, getPageChat, saveChat, tabScopedKey } from "@/lib/page-chats"
import { getPreferences } from "@/lib/preferences"
import { buildSystemPrompt } from "@/lib/prompts"
import {
  getProviderLastUsed,
  getProviderSettings,
  markProviderUsed,
  pickDefaultProvider,
} from "@/lib/settings"
import { PROVIDERS, type ChatMessage, type ImageAttachment, type ProviderId } from "@/lib/types"
import { cn } from "@/lib/utils"

const DEFAULT_SIZE: Size = { width: 400, height: 540 }
const PILL_SIZE: Size = { width: 48, height: 48 }
// A click is never perfectly still; below this it isn't a drag.
const DRAG_THRESHOLD = 6
const MAX_QUOTE = 240

const RESIZE_HANDLES = [
  { direction: "n", className: "inset-x-3 top-0 h-1.5 cursor-ns-resize" },
  { direction: "s", className: "inset-x-3 bottom-0 h-1.5 cursor-ns-resize" },
  { direction: "w", className: "inset-y-3 left-0 w-1.5 cursor-ew-resize" },
  { direction: "e", className: "inset-y-3 right-0 w-1.5 cursor-ew-resize" },
  { direction: "nw", className: "left-0 top-0 size-3 cursor-nwse-resize" },
  { direction: "ne", className: "right-0 top-0 size-3 cursor-nesw-resize" },
  { direction: "sw", className: "left-0 bottom-0 size-3 cursor-nesw-resize" },
] as const

const PAGE_UNREADABLE = "Couldn't find readable text on this page. Try selecting the part you need."

/** Page text travels inside the prompt, since that works with every provider.
 * It's sent once, not repeated with later messages. */
function withPageContent(text: string, page: PageContent | null): string {
  if (!page) return text
  return `Page content ("${page.title}", ~${page.wordCount} words):\n"""${page.text}"""\n\n${text}`
}

export function Sidebar({ session, onClose }: { session: Session; onClose: () => void }) {
  const [provider, setProvider] = useState<ProviderId>(PROVIDERS[0].id)
  const providers = useProviders()
  const { messages, live, currentModel, send, stop, retry, load } = useChat(provider)

  // The passage the conversation is currently about.
  const [context, setContext] = useState<Pick<Session, "text" | "range"> | null>(null)
  const [page, setPage] = useState<PageContent | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)
  const [isRestored, setIsRestored] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [composerKey, setComposerKey] = useState(0)

  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  // Falls back to a shared bucket if the tab id can't be determined.
  const tabIdRef = useRef<number | string>("unknown")
  const pageUrlRef = useRef(window.location.href)
  const handledSessionRef = useRef(0)
  /** How to insert each reply, since each may be about a different selection. */
  const insertersRef = useRef(new Map<string, NonNullable<Session["insert"]>>())

  const { getFrame, setFrame, reclamp, moveHandleProps, resizeHandleProps } = useWindowFrame(
    containerRef,
    defaultCornerFrame(DEFAULT_SIZE)
  )

  useEffect(() => {
    window.addEventListener("resize", reclamp)
    return () => window.removeEventListener("resize", reclamp)
  }, [reclamp])

  useEffect(() => clearPageHighlight, [])

  // --- Restore this page's conversation and pick a provider ----------------

  // Preference order: what this page's chat last used, then the most recently
  // used provider overall, then the first connected one.
  useEffect(() => {
    let isCancelled = false
    async function restore() {
      const [settings, tabId, lastUsed, preferences] = await Promise.all([
        getProviderSettings(),
        getTabId(),
        getProviderLastUsed(),
        getPreferences(),
      ])
      if (tabId !== undefined) tabIdRef.current = tabId
      const saved = await getPageChat(tabIdRef.current, pageUrlRef.current)
      if (isCancelled) return

      setFrame(defaultCornerFrame(getFrame(), preferences.defaultCorner))
      const connected = connectedProviders(settings)
      if (saved) load(saved.messages)
      setProvider(
        saved && connected[saved.provider]
          ? saved.provider
          : (pickDefaultProvider(connected, lastUsed) ?? PROVIDERS[0].id)
      )
      setIsRestored(true)
    }
    void restore()
    return () => {
      isCancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!isRestored || messages.length === 0) return
    const url = pageUrlRef.current
    saveChat(tabScopedKey(tabIdRef.current, url), document.title || url, { provider, messages }, url)
      .catch((err: unknown) => console.warn("ClickBuddy couldn't save this chat:", err))
  }, [isRestored, provider, messages])

  useEffect(() => {
    if (isRestored) void markProviderUsed(provider)
  }, [isRestored, provider])

  // --- Minimize / close ----------------------------------------------------

  const fullSizeRef = useRef<Size>(DEFAULT_SIZE)

  // Both directions keep the bottom-right corner in place.
  const resizeTo = useCallback(
    (size: Size, minSize: Size) => {
      const { x, y, width, height } = getFrame()
      setFrame({ x: x + width - size.width, y: y + height - size.height, ...size }, { minSize })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  function minimize() {
    const { width, height } = getFrame()
    fullSizeRef.current = { width, height }
    resizeTo(PILL_SIZE, PILL_SIZE)
    setIsMinimized(true)
  }

  const restoreWindow = useCallback(() => {
    resizeTo(fullSizeRef.current, NORMAL_MIN_SIZE)
    setIsMinimized(false)
  }, [resizeTo])

  /** The conversation isn't lost: it moves to the Home page's history. */
  function archive() {
    const url = pageUrlRef.current
    void archiveTabChat(tabIdRef.current, url, document.title || url, { provider, messages })
  }

  function handleClose() {
    archive()
    onClose()
  }

  function handleNewChat() {
    archive()
    load([])
    clearPageHighlight()
    setContext(null)
    setPage(null)
    setPageError(null)
    setComposerKey((k) => k + 1)
  }

  // --- Sending -------------------------------------------------------------

  const isConnected = Boolean(providers.connected[provider])
  const isReady = isRestored && providers.isLoaded && isConnected

  // Each session is one request from the page: a menu action, the shortcut,
  // "Read this page". Runs once per request, as soon as we're able to.
  useEffect(() => {
    if (handledSessionRef.current === session.id) return
    if (session.text) setContext({ text: session.text, range: session.range })
    if (isMinimized) restoreWindow()
    if (!isReady) return
    handledSessionRef.current = session.id

    const { action, text, insert } = session
    if (session.readPage) {
      const content = extractPageContent()
      if (!content) {
        setPageError(PAGE_UNREADABLE)
        return
      }
      send({
        message: { content: "Summarize this page.", pageContentTitle: content.title },
        prompt: withPageContent("Summarize this page into key points.", content),
        systemPrompt: buildSystemPrompt(),
      })
      return
    }
    if (action.instruction === null) {
      inputRef.current?.focus()
      return
    }
    const replyId = send({
      message: {
        content: action.label,
        // The passage is already pinned on top; repeating it only helps once
        // a chat has moved from one passage to another.
        quote: messages.length > 0 ? text.slice(0, MAX_QUOTE) : undefined,
      },
      prompt: action.instruction,
      systemPrompt: buildSystemPrompt(text),
      insertable: action.insertable && insert !== undefined,
    })
    if (insert) insertersRef.current.set(replyId, insert)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, isReady])

  function handleSend(text: string, image: ImageAttachment | null) {
    const fallback = page ? "Summarize this page." : "Describe this image."
    send({
      message: {
        content: text || fallback,
        imageDataUrl: image?.thumbnailUrl,
        pageContentTitle: page?.title,
      },
      prompt: withPageContent(text || fallback, page),
      systemPrompt: buildSystemPrompt(context?.text),
      image: image ?? undefined,
    })
    setPage(null)
  }

  function togglePage() {
    setPageError(null)
    if (page) {
      setPage(null)
      return
    }
    const content = extractPageContent()
    if (content) setPage(content)
    else setPageError(PAGE_UNREADABLE)
  }

  const contextText = context?.text
  const getTranscript = useCallback(
    (uptoId: string) => {
      const included = messages.slice(0, messages.findIndex((m) => m.id === uptoId) + 1)
      const lines = contextText ? [`Context from the page:\n"${contextText}"`, ""] : []
      for (const m of included) {
        if (m.role === "user") lines.push(`Me: ${m.content}`)
        else if (m.role === "assistant") lines.push(`Assistant: ${m.content}`)
      }
      return lines.join("\n")
    },
    [messages, contextText]
  )

  // Inserters return the same function each time, so memoized bubbles stay put.
  const boundInsertersRef = useRef(new Map<string, () => Promise<boolean>>())
  const getInsert = useCallback((message: ChatMessage) => {
    const insert = message.insertable && insertersRef.current.get(message.id)
    if (!insert) return undefined
    const bound = boundInsertersRef.current
    if (!bound.has(message.id)) bound.set(message.id, () => insert(message.content))
    return bound.get(message.id)
  }, [])

  // --- Rendering -----------------------------------------------------------

  const activeProvider = PROVIDERS.find((p) => p.id === provider)!
  const model = currentModel ?? providers.models[provider] ?? activeProvider.model
  const frame = getFrame()

  // Positioned by transform, written straight to this element while dragging
  // (see useWindowFrame), so it must have no transition or animation of its
  // own — the entrance animation lives on the element inside.
  return (
    <div
      ref={containerRef}
      className="fixed top-0 left-0 z-40"
      style={{
        transform: `translate(${frame.x}px, ${frame.y}px)`,
        width: frame.width,
        height: frame.height,
      }}
      onKeyDown={(e) => {
        // Only from inside the chat: Escape on the page belongs to the page.
        // (Menus portal elsewhere, so their Escape isn't ours either.)
        if (e.key !== "Escape" || !containerRef.current?.contains(e.target as Node)) return
        e.preventDefault()
        if (live) stop()
        else handleClose()
      }}
    >
      {isMinimized ? (
        <MinimizedPill
          isBusy={live !== null}
          moveHandleProps={moveHandleProps}
          onRestore={restoreWindow}
        />
      ) : (
        <div
          role="dialog"
          aria-label="ClickBuddy"
          className="flex size-full animate-in flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-2xl ring-1 ring-foreground/10 duration-150 fade-in-0 zoom-in-95 motion-reduce:animate-none"
        >
          <div className="flex items-center gap-2 py-1.5 pr-1.5 pl-3">
            <button
              type="button"
              onClick={() => openHomePage(tabScopedKey(tabIdRef.current, pageUrlRef.current))}
              aria-label="Open ClickBuddy Home"
              title="Open ClickBuddy Home, with all your chats"
              className="shrink-0 rounded"
            >
              <img src={BRAND_ICON_URL} alt="" className="size-5" draggable={false} />
            </button>
            {/* The drag handle is a sibling of the buttons, not their parent,
                so dragging can't swallow their clicks. */}
            <div
              className="flex min-w-0 flex-1 cursor-grab flex-col justify-center self-stretch leading-tight select-none active:cursor-grabbing"
              {...moveHandleProps}
            >
              <span className="truncate text-sm font-medium">ClickBuddy</span>
              <span className="truncate text-[11px] text-muted-foreground" title={model}>
                {isRestored && model}
              </span>
            </div>
            {/* Held back until we know which provider this chat uses, so it
                doesn't flash the wrong one. */}
            {isRestored && (
              <ModelSelector
                value={provider}
                onChange={setProvider}
                connected={providers.connected}
                modelLabels={providers.models}
              />
            )}
            <div className="flex shrink-0 items-center">
              <HeaderButton label="New chat" onClick={handleNewChat}>
                <MessageSquarePlus />
              </HeaderButton>
              <HeaderButton label="Settings" onClick={openOptionsPage}>
                <Settings />
              </HeaderButton>
              <HeaderButton label="Minimize" onClick={minimize}>
                <Minus />
              </HeaderButton>
              <HeaderButton label="Close (saved to ClickBuddy Home)" onClick={handleClose}>
                <X />
              </HeaderButton>
            </div>
          </div>
          <Separator />

          {context && (
            <>
              <div
                className="group flex shrink-0 items-start gap-2 px-3 py-2 text-xs text-muted-foreground"
                onMouseEnter={() => context.range && locateOnPage(context.range)}
                onMouseLeave={clearPageHighlight}
              >
                <Quote className="mt-0.5 size-3.5 shrink-0" />
                <p className="line-clamp-2 max-h-32 flex-1 overflow-y-auto break-words group-hover:line-clamp-none">
                  {context.text}
                </p>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Stop using this passage"
                  title="Stop using this passage"
                  className="-my-0.5"
                  onClick={() => {
                    clearPageHighlight()
                    setContext(null)
                  }}
                >
                  <X />
                </Button>
              </div>
              <Separator />
            </>
          )}

          {!isRestored || !providers.isLoaded ? (
            <div className="flex-1" />
          ) : !isConnected ? (
            <ConnectProviderPrompt provider={activeProvider} />
          ) : (
            <>
              <MessageList
                messages={messages}
                live={live}
                provider={activeProvider}
                getInsert={getInsert}
                getTranscript={getTranscript}
                onRetry={retry}
                empty={
                  <p className="px-6 pt-8 text-center text-sm text-muted-foreground">
                    {context
                      ? "Ask anything about the passage above."
                      : "Ask anything, or select text on the page to talk about it."}
                  </p>
                }
              />
              <Separator />
              <Composer
                key={composerKey}
                inputRef={inputRef}
                isBusy={live !== null}
                canSendEmpty={page !== null}
                placeholder={messages.length > 0 ? "Ask a follow-up…" : "Ask a question…"}
                onSend={handleSend}
                onStop={stop}
                tools={
                  <Button
                    variant={page ? "secondary" : "ghost"}
                    size="icon-lg"
                    aria-label="Include this page"
                    aria-pressed={page !== null}
                    title="Include this page's text with your question"
                    onClick={togglePage}
                  >
                    <FileText />
                  </Button>
                }
                attachments={
                  <>
                    {pageError && (
                      <p role="alert" className="px-3 pt-2 text-xs text-destructive">
                        {pageError}
                      </p>
                    )}
                    {page && (
                      <AttachmentRow label="Remove page" onRemove={() => setPage(null)}>
                        <FileText className="size-4 shrink-0" />
                        <span className="min-w-0 truncate">
                          {page.title} (~{page.wordCount.toLocaleString()} words)
                        </span>
                      </AttachmentRow>
                    )}
                  </>
                }
              />
            </>
          )}
        </div>
      )}

      {!isMinimized && (
        <>
          {RESIZE_HANDLES.map(({ direction, className }) => (
            <div
              key={direction}
              className={cn("absolute", className)}
              {...resizeHandleProps(direction)}
            />
          ))}
          <div
            className="absolute right-0 bottom-0 flex size-4 cursor-nwse-resize items-end justify-end text-muted-foreground/50 hover:text-muted-foreground"
            title="Drag to resize"
            {...resizeHandleProps("se")}
          >
            <GripVertical className="size-3 rotate-45" />
          </div>
        </>
      )}
    </div>
  )
}

function HeaderButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Button variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={onClick}>
      {children}
    </Button>
  )
}

/** The chat stays alive behind this; click to bring it back, drag to move it. */
function MinimizedPill({
  isBusy,
  moveHandleProps,
  onRestore,
}: {
  isBusy: boolean
  moveHandleProps: ReturnType<typeof useWindowFrame>["moveHandleProps"]
  onRestore: () => void
}) {
  const startRef = useRef<{ x: number; y: number } | null>(null)
  const hasMovedRef = useRef(false)

  return (
    <button
      type="button"
      aria-label="Restore ClickBuddy"
      title="Click to restore, drag to move"
      className="flex size-full animate-in cursor-grab touch-none items-center justify-center rounded-full bg-popover shadow-2xl ring-1 ring-foreground/10 duration-150 fade-in-0 zoom-in-75 active:cursor-grabbing motion-reduce:animate-none"
      onPointerDown={(e) => {
        startRef.current = { x: e.clientX, y: e.clientY }
        hasMovedRef.current = false
        moveHandleProps.onPointerDown(e)
      }}
      onPointerMove={(e) => {
        const start = startRef.current
        if (!start) return
        // Hold still until it's clearly a drag, or every click would nudge it.
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) >= DRAG_THRESHOLD) {
          hasMovedRef.current = true
        }
        if (hasMovedRef.current) moveHandleProps.onPointerMove(e)
      }}
      onPointerUp={(e) => {
        startRef.current = null
        moveHandleProps.onPointerUp(e)
      }}
      onPointerCancel={(e) => {
        startRef.current = null
        moveHandleProps.onPointerCancel(e)
      }}
      onClick={() => {
        if (!hasMovedRef.current) onRestore()
        hasMovedRef.current = false
      }}
    >
      <img
        src={BRAND_ICON_URL}
        alt=""
        className={cn("size-8", isBusy && "animate-pulse")}
        draggable={false}
      />
    </button>
  )
}

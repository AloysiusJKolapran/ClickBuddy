import { useCallback, useEffect, useRef, useState } from "react"
import {
  ClipboardPaste,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Quote,
  Settings,
  SquareArrowOutUpRight,
  Trash2,
  X,
} from "lucide-react"
import { SettingsView } from "@/chat/settings-view"
import { Composer } from "@/components/chat/composer"
import { MessageList } from "@/components/chat/message-list"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { ConnectProviderPrompt } from "@/content/components/connect-provider-prompt"
import { ModelSelector } from "@/content/components/model-selector"
import { useChat } from "@/hooks/use-chat"
import { connectedProviders, useProviders } from "@/hooks/use-providers"
import { BRAND_ICON_URL, MASCOT_FACE_URL } from "@/lib/brand"
import { onCompanionHandoff } from "@/lib/companion"
import { openHomePage } from "@/lib/messaging"
import { deleteChat, getAllChats, getChat, saveChat, type PageChat } from "@/lib/page-chats"
import { getPreferences, onPreferencesChanged } from "@/lib/preferences"
import { buildSystemPrompt } from "@/lib/prompts"
import {
  ASK_ACTION,
  DEFAULT_QUICK_ACTIONS_CONFIG,
  getQuickActionsConfig,
  getVisiblePrompts,
  type PromptDef,
} from "@/lib/quick-actions"
import { getProviderLastUsed, getProviderSettings, pickDefaultProvider } from "@/lib/settings"
import { useTheme } from "@/lib/theme"
import { PROVIDERS, type ChatMessage, type ImageAttachment, type ProviderId } from "@/lib/types"
import { cn } from "@/lib/utils"

const params = new URLSearchParams(window.location.search)
// The companion window: the same chat without the history panel, opened by
// the system-wide shortcut (see lib/companion.ts).
const IS_COMPACT = params.has("compact")
const MAX_QUOTE = 240

function newChatId() {
  return `standalone:${Date.now()}:${Math.random().toString(36).slice(2)}`
}

function timeGreeting() {
  const hour = new Date().getHours()
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"
}

// Five phrasings to rotate through (like Claude/Gemini's home screen) so the
// greeting doesn't feel static every time the Home page is opened or a new
// chat is started.
const GREETINGS: Array<(name: string) => string> = [
  (name) => (name ? `${timeGreeting()}, ${name}` : timeGreeting()),
  (name) => (name ? `Welcome back, ${name}` : "Welcome back"),
  (name) => (name ? `Hey ${name}, what's on your mind?` : "What's on your mind?"),
  (name) => (name ? `Good to see you, ${name}` : "Good to see you"),
  (name) => (name ? `Ready when you are, ${name}` : "Ready when you are"),
]

export function App() {
  const [chats, setChats] = useState<Array<PageChat & { id: string }>>([])
  const [activeId, setActiveId] = useState<string>(newChatId)
  const [provider, setProvider] = useState<ProviderId>(PROVIDERS[0].id)
  const providers = useProviders()
  const { messages, live, currentModel, send, stop, retry, load } = useChat(provider)

  /** Text brought in from elsewhere for this chat to be about. */
  const [context, setContext] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [quickActions, setQuickActions] = useState<PromptDef[]>(() =>
    getVisiblePrompts(DEFAULT_QUICK_ACTIONS_CONFIG)
  )
  const [isPanelCollapsed, setIsPanelCollapsed] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [displayName, setDisplayName] = useState("")
  const [greetingIndex, setGreetingIndex] = useState(() =>
    Math.floor(Math.random() * GREETINGS.length)
  )
  const inputRef = useRef<HTMLTextAreaElement>(null)
  /** The open chat as stored: tells real changes from merely viewing it, and
   * keeps a page chat's title and link intact when it's continued here. */
  const storedRef = useRef<{ messages: ChatMessage[]; title?: string; url?: string } | null>(null)

  useTheme(document.documentElement)

  const refreshChats = useCallback(() => {
    if (!IS_COMPACT) void getAllChats().then(setChats)
  }, [])

  const openChat = useCallback(
    async (id: string) => {
      const chat = await getChat(id)
      if (!chat) return
      storedRef.current = chat
      setActiveId(id)
      setProvider(chat.provider)
      load(chat.messages)
      setContext(null)
      setShowSettings(false)
    },
    [load]
  )

  const startNewChat = useCallback(() => {
    storedRef.current = null
    setActiveId(newChatId())
    load([])
    setContext(null)
    setNotice(null)
    setShowSettings(false)
    // Any index but the current one, so the greeting visibly changes.
    setGreetingIndex(
      (i) => (i + 1 + Math.floor(Math.random() * (GREETINGS.length - 1))) % GREETINGS.length
    )
  }, [load])

  useEffect(() => {
    refreshChats()
    void getPreferences().then((p) => setDisplayName(p.displayName))
    void getQuickActionsConfig().then((config) => setQuickActions(getVisiblePrompts(config)))

    const openId = params.get("open")
    void Promise.all([getProviderSettings(), getProviderLastUsed()]).then(
      ([settings, lastUsed]) => {
        const preferred = pickDefaultProvider(connectedProviders(settings), lastUsed)
        if (preferred) setProvider(preferred)
        if (openId) void openChat(openId)
      }
    )
    return onPreferencesChanged((p) => setDisplayName(p.displayName))
  }, [openChat, refreshChats])

  useEffect(() => {
    if (!IS_COMPACT) return
    return onCompanionHandoff(({ text, notice: message }) => {
      // New text means a new topic; without any, just pick up where we were.
      if (text) {
        startNewChat()
        setContext(text)
      }
      setNotice(message ?? null)
      inputRef.current?.focus()
    })
  }, [startNewChat])

  useEffect(() => {
    const stored = storedRef.current
    if (messages.length === 0 || messages === stored?.messages) return
    const title =
      stored?.title ||
      messages.find((m) => m.role === "user")?.content.slice(0, 60) ||
      "New chat"
    saveChat(activeId, title, { provider, messages }, stored?.url)
      .then(refreshChats)
      .catch((err: unknown) => console.warn("ClickBuddy couldn't save this chat:", err))
  }, [activeId, provider, messages, refreshChats])

  async function handleDelete(id: string) {
    await deleteChat(id)
    if (id === activeId) startNewChat()
    refreshChats()
  }

  async function pasteContext() {
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (text) {
        setContext(text)
        setNotice(null)
      } else {
        setNotice("There's no text on your clipboard. Copy something first.")
      }
    } catch {
      setNotice("Chrome blocked clipboard access. Press Ctrl+V in the message box instead.")
    }
    inputRef.current?.focus()
  }

  function runAction(action: PromptDef) {
    if (!context || action.instruction === null) return
    send({
      message: { content: action.label, quote: context.slice(0, MAX_QUOTE) },
      prompt: action.instruction,
      systemPrompt: buildSystemPrompt(context),
    })
  }

  function handleSend(text: string, image: ImageAttachment | null) {
    setNotice(null)
    send({
      message: { content: text || "Describe this image.", imageDataUrl: image?.thumbnailUrl },
      systemPrompt: buildSystemPrompt(context ?? undefined),
      image: image ?? undefined,
    })
  }

  const activeProvider = PROVIDERS.find((p) => p.id === provider)!
  const model = currentModel ?? providers.models[provider] ?? activeProvider.model
  const isConnected = Boolean(providers.connected[provider])

  const greeting = (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
      <img src={BRAND_ICON_URL} alt="" className="size-10" />
      <p className={cn("font-medium text-balance", IS_COMPACT ? "text-lg" : "text-2xl")}>
        {GREETINGS[greetingIndex](displayName)}
      </p>
      {context ? (
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {quickActions
            .filter((action) => action.id !== ASK_ACTION.id)
            .map((action) => (
              <Button key={action.id} size="sm" variant="outline" onClick={() => runAction(action)}>
                {action.label}
              </Button>
            ))}
        </div>
      ) : IS_COMPACT ? (
        <>
          <p className="max-w-72 text-sm text-muted-foreground">
            Copy text from any app, then bring it in here.
          </p>
          <Button size="sm" variant="outline" className="mt-1" onClick={pasteContext}>
            <ClipboardPaste />
            Use copied text
          </Button>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">How can I help you today?</p>
      )}
    </div>
  )

  return (
    <div className="flex h-screen bg-background text-foreground">
      {!IS_COMPACT && (
        <div
          // inert keeps the hidden panel's buttons out of the tab order.
          inert={isPanelCollapsed}
          className={cn(
            "flex shrink-0 flex-col overflow-hidden border-r transition-[width] duration-150 motion-reduce:transition-none",
            isPanelCollapsed ? "w-0 border-r-0" : "w-64"
          )}
        >
          <div className="flex items-center justify-between gap-2 p-2.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <img src={MASCOT_FACE_URL} alt="" className="size-5 shrink-0" />
              <span className="truncate font-medium">ClickBuddy</span>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Hide chat history"
              title="Hide chat history"
              onClick={() => setIsPanelCollapsed(true)}
            >
              <PanelLeftClose />
            </Button>
          </div>
          <div className="px-2">
            <Button size="sm" className="w-full" onClick={startNewChat}>
              <MessageSquarePlus />
              New chat
            </Button>
          </div>
          <Separator className="my-2" />
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {chats.map((chat) => (
              <div
                key={chat.id}
                className={cn(
                  "group flex items-start rounded-md hover:bg-accent",
                  chat.id === activeId && "bg-accent"
                )}
              >
                <button
                  type="button"
                  onClick={() => openChat(chat.id)}
                  className="min-w-0 flex-1 rounded-md px-2 py-1.5 text-left"
                >
                  <span className="block truncate text-xs font-medium">{chat.title}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {chat.messages.at(-1)?.content}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete chat: ${chat.title}`}
                  title="Delete chat"
                  onClick={() => handleDelete(chat.id)}
                  className="m-1 shrink-0 rounded p-1 opacity-0 group-hover:opacity-100 hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
            {chats.length === 0 && (
              <p className="px-2 py-4 text-center text-xs text-muted-foreground">No chats yet.</p>
            )}
          </div>
          <Separator />
          <div className="p-2">
            <Button
              size="sm"
              variant={showSettings ? "secondary" : "ghost"}
              className="w-full justify-start"
              onClick={() => setShowSettings((s) => !s)}
            >
              <Settings />
              Settings
            </Button>
          </div>
        </div>
      )}

      {isPanelCollapsed && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Show chat history"
          title="Show chat history"
          onClick={() => setIsPanelCollapsed(false)}
          className="fixed top-2 left-2 z-10"
        >
          <PanelLeftOpen />
        </Button>
      )}

      {showSettings ? (
        <div className="min-w-0 flex-1 overflow-y-auto">
          <SettingsView />
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2 border-b p-2">
            {IS_COMPACT && (
              <>
                <Button size="sm" variant="ghost" onClick={startNewChat}>
                  <MessageSquarePlus />
                  New chat
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Open the full ClickBuddy Home"
                  title="Open the full ClickBuddy Home"
                  onClick={() => openHomePage(messages.length > 0 ? activeId : undefined)}
                >
                  <SquareArrowOutUpRight />
                </Button>
              </>
            )}
            <span className="ml-auto min-w-0 truncate text-xs text-muted-foreground" title={model}>
              {model}
            </span>
            <ModelSelector
              value={provider}
              onChange={setProvider}
              connected={providers.connected}
              modelLabels={providers.models}
            />
          </div>

          {notice && (
            <p role="status" className="border-b bg-muted px-3 py-2 text-xs">
              {notice}
            </p>
          )}
          {context && (
            <div className="mx-auto flex w-full max-w-2xl items-start gap-2 px-3 py-2 text-xs text-muted-foreground">
              <Quote className="mt-0.5 size-3.5 shrink-0" />
              <p className="line-clamp-3 flex-1 break-words">{context}</p>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Stop using this text"
                title="Stop using this text"
                onClick={() => setContext(null)}
              >
                <X />
              </Button>
            </div>
          )}

          {providers.isLoaded && !isConnected && messages.length === 0 ? (
            <ConnectProviderPrompt provider={activeProvider} />
          ) : (
            <MessageList
              messages={messages}
              live={live}
              provider={activeProvider}
              onRetry={retry}
              empty={greeting}
              className="mx-auto max-w-2xl"
            />
          )}

          {isConnected && (
            <>
              <Separator />
              <Composer
                key={activeId}
                inputRef={inputRef}
                className="mx-auto w-full max-w-2xl"
                isBusy={live !== null}
                placeholder="Ask ClickBuddy…"
                onSend={handleSend}
                onStop={stop}
              />
            </>
          )}
        </div>
      )}
    </div>
  )
}

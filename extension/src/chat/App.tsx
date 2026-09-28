import { useEffect, useRef, useState } from "react"
import {
  ImagePlus,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  SendHorizontal,
  Settings,
  Trash2,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Separator } from "@/components/ui/separator"
import { Markdown } from "@/content/components/markdown"
import { ModelSelector } from "@/content/components/model-selector"
import { SettingsView } from "@/chat/settings-view"
import { BRAND_ICON_URL, MASCOT_FACE_URL } from "@/lib/brand"
import { generateReply } from "@/lib/messaging"
import { fileToImageAttachment } from "@/lib/image"
import { getProviderSettings, onProviderSettingsChanged } from "@/lib/settings"
import { getPreferences, onPreferencesChanged } from "@/lib/preferences"
import { useTheme } from "@/lib/theme"
import { deleteChat, getAllChats, getChat, saveChat, type PageChat } from "@/lib/page-chats"
import { buildSystemPrompt } from "@/lib/prompts"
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
  return `home-${messageId}`
}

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

function toApiHistory(messages: ChatMessage[]): ApiChatMessage[] {
  return messages
    .filter(
      (m): m is ChatMessage & { role: "user" | "assistant" } =>
        m.role === "user" || m.role === "assistant"
    )
    .map((m) => ({ role: m.role, content: m.content }))
}

export function App() {
  const [chats, setChats] = useState<Array<PageChat & { id: string }>>([])
  const [activeId, setActiveId] = useState<string>(newChatId)
  const [provider, setProvider] = useState<ProviderId>("anthropic")
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState("")
  const [attachedImage, setAttachedImage] = useState<ImageAttachment | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const [isThinking, setIsThinking] = useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [connectedMap, setConnectedMap] = useState<Partial<Record<ProviderId, boolean>>>({})
  const [modelLabelMap, setModelLabelMap] = useState<Partial<Record<ProviderId, string>>>({})
  const [currentModel, setCurrentModel] = useState<string | undefined>()
  const [isLoaded, setIsLoaded] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [displayName, setDisplayName] = useState("")
  const [greetingIndex, setGreetingIndex] = useState(0)
  const lastGreetingIndexRef = useRef<number | undefined>(undefined)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)

  useTheme(document.documentElement)

  function rollGreeting() {
    let index = Math.floor(Math.random() * GREETINGS.length)
    if (index === lastGreetingIndexRef.current) {
      index = (index + 1) % GREETINGS.length
    }
    lastGreetingIndexRef.current = index
    setGreetingIndex(index)
  }

  // Picking the greeting here (mount = opening/"logging in to" the Home
  // page) rather than baking it into initial state lets every fresh visit
  // roll a new one instead of reusing whatever the previous render had.
  useEffect(() => {
    rollGreeting()
    getPreferences().then((p) => setDisplayName(p.displayName))
    return onPreferencesChanged((p) => setDisplayName(p.displayName))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
    getProviderSettings().then(apply)
    return onProviderSettingsChanged(apply)
  }, [])

  useEffect(() => {
    getAllChats().then(setChats)
  }, [])

  // Whichever chat the sidebar's brand-icon click pointed at (?open=<id>),
  // via the URL rather than the extension messaging system since this page
  // opens as a completely independent tab.
  useEffect(() => {
    const openId = new URLSearchParams(window.location.search).get("open")
    if (!openId) {
      setIsLoaded(true)
      return
    }
    getChat(openId).then((chat) => {
      if (chat) {
        setActiveId(openId)
        setProvider(chat.provider)
        setMessages(chat.messages)
      }
      setIsLoaded(true)
    })
  }, [])

  useEffect(() => {
    viewportRef.current?.scrollTo({ top: viewportRef.current.scrollHeight, behavior: "smooth" })
  }, [messages, isThinking])

  // Persisted the same way the floating sidebar does it: a plain effect
  // reacting to state changes, not a side effect stuffed inside a setState
  // updater (which risks double-firing under React's dev-mode double-invoke).
  // Refreshing the list *after* the save resolves (not as a separate effect
  // racing it) keeps the left panel's preview from ever showing stale data.
  useEffect(() => {
    if (!isLoaded || messages.length === 0) return
    const title = messages.find((m) => m.role === "user")?.content.slice(0, 60) || "New chat"
    saveChat(activeId, title, { provider, messages }).then(() => {
      getAllChats().then(setChats)
    })
  }, [isLoaded, activeId, provider, messages])

  async function loadChat(id: string) {
    const chat = await getChat(id)
    if (!chat) return
    setActiveId(id)
    setProvider(chat.provider)
    setMessages(chat.messages)
    setCurrentModel(undefined)
    setDraft("")
    setAttachedImage(null)
    setShowSettings(false)
  }

  function startNewChat() {
    setActiveId(newChatId())
    setMessages([])
    setDraft("")
    setAttachedImage(null)
    setImageError(null)
    setCurrentModel(undefined)
    setShowSettings(false)
    rollGreeting()
  }

  async function handleDelete(id: string, e: React.MouseEvent) {
    e.stopPropagation()
    await deleteChat(id)
    if (id === activeId) startNewChat()
    getAllChats().then(setChats)
  }

  const isConnected = Boolean(connectedMap[provider])

  function runGenerate(userPrompt: string, history: ApiChatMessage[], image?: ImageAttachment) {
    setIsThinking(true)
    generateReply({
      provider,
      systemPrompt: buildSystemPrompt(),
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
        next.push({ id: nextId(), role: "assistant", content: response.text })
        return next
      })
      setIsThinking(false)
    })
  }

  function handleSend() {
    const text = draft.trim()
    if ((!text && !attachedImage) || isThinking || !isConnected) return
    const history = toApiHistory(messages)
    const image = attachedImage
    setMessages((prev) => [
      ...prev,
      {
        id: nextId(),
        role: "user",
        content: text || "(sent an image)",
        imageDataUrl: image?.dataUrl,
      },
    ])
    setDraft("")
    setAttachedImage(null)
    runGenerate(text || "Describe or analyze this image.", history, image ?? undefined)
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

  const activeProvider = PROVIDERS.find((p) => p.id === provider)!
  const displayModel = currentModel ?? modelLabelMap[provider] ?? activeProvider.model

  return (
    <div className="flex h-screen bg-background text-foreground">
      {/* Left: chat history — brand + collapse toggle live in this panel's
          own header (Gemini-style: they scroll away together), not in a
          window-wide navbar. */}
      <div
        className={cn(
          "flex shrink-0 flex-col overflow-hidden border-r transition-[width] duration-150",
          isSidebarCollapsed ? "w-0 border-r-0" : "w-64"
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
            onClick={() => setIsSidebarCollapsed(true)}
          >
            <PanelLeftClose className="size-4" />
          </Button>
        </div>
        <div className="px-2">
          <Button size="sm" className="w-full" onClick={startNewChat}>
            <MessageSquarePlus className="size-4" />
            New chat
          </Button>
        </div>
        <Separator className="my-2" />
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {chats.map((chat) => (
            <button
              key={chat.id}
              type="button"
              onClick={() => loadChat(chat.id)}
              className={cn(
                "group flex w-full items-start justify-between gap-1 rounded-md px-2 py-1.5 text-left hover:bg-accent",
                chat.id === activeId && "bg-accent"
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium">{chat.title}</span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {chat.messages.at(-1)?.content}
                </span>
              </span>
              <span
                role="button"
                aria-label="Delete chat"
                onClick={(e) => handleDelete(chat.id, e)}
                className="mt-0.5 shrink-0 rounded p-0.5 opacity-0 hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
              >
                <Trash2 className="size-3.5" />
              </span>
            </button>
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
            <Settings className="size-4" />
            Settings
          </Button>
        </div>
      </div>

      {/* Floating reopen button — the panel-header toggle above disappears
          along with the rest of the panel once collapsed, so this is what
          lets the user bring it back (mirrors Gemini's collapsed state:
          just the bare icon floating at the corner, no bar/brand). */}
      {isSidebarCollapsed && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Show chat history"
          title="Show chat history"
          onClick={() => setIsSidebarCollapsed(false)}
          className="fixed top-2 left-2 z-10 bg-background/80 shadow-sm backdrop-blur-sm"
        >
          <PanelLeftOpen className="size-4" />
        </Button>
      )}

      {/* Right: the active conversation, or Settings */}
      {showSettings ? (
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-end border-b p-2.5">
            <span className="text-sm text-muted-foreground">Settings</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <SettingsView />
          </div>
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-end gap-2 border-b p-2.5">
            <span className="hidden truncate text-xs text-muted-foreground sm:inline">
              Using {displayModel}
            </span>
            <ModelSelector
              value={provider}
              onChange={setProvider}
              connected={connectedMap}
              modelLabels={modelLabelMap}
            />
          </div>
          <div ref={viewportRef} className="min-h-0 flex-1 overflow-y-auto">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
                <img src={BRAND_ICON_URL} alt="" className="size-9 opacity-80" />
                <p className="text-2xl font-medium text-foreground">
                  {GREETINGS[greetingIndex](displayName)}
                </p>
                <p className="text-sm text-muted-foreground">How can I help you today?</p>
              </div>
            ) : (
          <div className="mx-auto flex max-w-2xl flex-col gap-3 p-4">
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
                  className="max-w-[85%] self-start rounded-lg bg-destructive/10 px-3 py-2 text-sm whitespace-pre-wrap text-destructive"
                >
                  {message.content}
                </div>
              ) : (
                <div
                  key={message.id}
                  className={cn(
                    "max-w-[85%] rounded-lg px-3 py-2",
                    message.role === "assistant"
                      ? "self-start bg-muted text-foreground"
                      : "self-end bg-primary text-primary-foreground"
                  )}
                >
                  {message.imageDataUrl && (
                    <img
                      src={message.imageDataUrl}
                      alt="Attached"
                      className="mb-1.5 max-h-64 rounded-md object-contain"
                    />
                  )}
                  <Markdown content={message.content} />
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
            )}
          </div>

          <Separator />

        {!isConnected ? (
          <div className="p-6 text-center text-sm text-muted-foreground">
            Add a {activeProvider.label} API key in Settings to chat.
          </div>
        ) : (
          <>
            {imageError && <p className="px-3 pt-2 text-xs text-destructive">{imageError}</p>}
            {attachedImage && (
              <div className="mx-auto flex w-full max-w-2xl items-center gap-2 px-3 pt-2">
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
            <div className="mx-auto flex w-full max-w-2xl items-end gap-2 p-3">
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
                aria-label="Attach image"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="size-4" />
              </Button>
              <Textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault()
                    handleSend()
                  }
                }}
                placeholder="Ask ClickBuddy…"
                className="max-h-32 min-h-9 resize-none text-sm"
                rows={1}
              />
              <Button
                size="icon"
                aria-label="Send"
                disabled={(!draft.trim() && !attachedImage) || isThinking}
                onClick={handleSend}
              >
                <SendHorizontal className="size-4" />
              </Button>
            </div>
          </>
        )}
        </div>
        )}
    </div>
  )
}

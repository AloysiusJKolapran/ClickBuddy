import { readFile } from "node:fs/promises"
import path from "node:path"
import {
  app,
  BrowserWindow,
  clipboard,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  protocol,
  screen,
  session,
  Tray,
} from "electron"
import type { GenerateEvent, GenerateRequest } from "../src/messaging"
import { deleteAllChats, deleteChat, getChat, listChats, saveChat } from "./chats"
import { findClaudeCode, generateWithClaudeCode } from "./claude-code"
import { checkGeminiKey, generateWithGemini } from "./gemini"
import { restrictApp, restrictContents, restrictSession } from "./network"
import { HOME_DIR } from "./paths"
import { getSettings, updateSettings } from "./settings"
import type { AppStatus, ClipboardText, Service } from "./shared"

const SCHEME = "clickbuddy"
// The Chrome extension already uses Ctrl+Shift+9. Whichever of these is free
// first wins, since another app may own one.
const SHORTCUTS = ["Control+Shift+Space", "Control+Alt+Space", "Control+Shift+8"]
const SIZE = { width: 440, height: 640 }

const BUILD_DIR = import.meta.dirname
const UI_DIR = path.join(BUILD_DIR, "ui")
const ICON = path.join(UI_DIR, "icon.png")

let window: BrowserWindow | undefined
let tray: Tray | undefined
let shortcut: string | null = null
let isQuitting = false
/** Read before the window had finished loading. */
let waiting: ClipboardText | undefined
let isWindowReady = false

// ---------------------------------------------------------------------------
// Replies
// ---------------------------------------------------------------------------

const replies = new Map<number, AbortController>()

async function getService(): Promise<Service> {
  const { service, geminiKey } = await getSettings()
  // Until the user picks, use whichever is ready.
  return service ?? (!geminiKey && findClaudeCode() ? "anthropic" : "google")
}

async function reply(id: number, request: GenerateRequest) {
  const cancel = new AbortController()
  replies.set(id, cancel)
  const emit = (event: GenerateEvent) => {
    if (!cancel.signal.aborted && window) window.webContents.send("reply", id, event)
  }
  try {
    if (request.provider === "anthropic") {
      await generateWithClaudeCode(request, emit, cancel.signal)
    } else {
      const { geminiKey } = await getSettings()
      if (!geminiKey) throw new Error("Add your Gemini key in Settings first.")
      await generateWithGemini(request, geminiKey, emit, cancel.signal)
    }
  } catch (error) {
    emit({ type: "error", error: describeError(error) })
  } finally {
    replies.delete(id)
  }
}

function describeError(error: unknown): string {
  if (!(error instanceof Error)) return "Something went wrong. Please try again."
  // Node reports every connection problem as this.
  if (error.message === "fetch failed") return "Couldn't reach Google. Check your internet connection."
  return error.message
}

// ---------------------------------------------------------------------------
// The window
// ---------------------------------------------------------------------------

function createWindow(): BrowserWindow {
  const created = new BrowserWindow({
    ...SIZE,
    minWidth: 340,
    minHeight: 420,
    show: false,
    title: "ClickBuddy",
    icon: ICON,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(BUILD_DIR, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  })
  created.setMenu(null)
  restrictContents(created.webContents)
  // Closing only hides it, so the shortcut keeps working. Quit from the tray.
  created.on("close", (event) => {
    if (isQuitting) return
    event.preventDefault()
    created.hide()
  })
  void created.loadURL(`${SCHEME}://app/index.html`)
  return created
}

function showWindow() {
  if (!window) return
  if (!window.isVisible()) {
    // Open on whichever screen the user is working on, near the cursor.
    const cursor = screen.getCursorScreenPoint()
    const { workArea } = screen.getDisplayNearestPoint(cursor)
    const { width, height } = window.getBounds()
    const clamp = (value: number, min: number, max: number) =>
      Math.round(Math.max(min, Math.min(value, max)))
    window.setPosition(
      clamp(cursor.x + 16, workArea.x, workArea.x + workArea.width - width),
      clamp(cursor.y + 16, workArea.y, workArea.y + workArea.height - height)
    )
  }
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

/** Password managers mark what they copy with this. */
const SECRET_FORMAT =
  'electron application/osclipboard;format="ExcludeClipboardContentFromMonitorProcessing"'

async function readClipboard(): Promise<ClipboardText> {
  try {
    if (await clipboard.has(SECRET_FORMAT)) return { text: null, isSecret: true }
    return { text: (await clipboard.readText()).trim() || null, isSecret: false }
  } catch {
    // Another app may be holding the clipboard. Still open the window.
    return { text: null, isSecret: false }
  }
}

/** Shows what was copied. Nothing is sent until the user picks an action. */
async function onShortcut() {
  if (window?.isFocused()) {
    window.hide()
    return
  }
  const found = await readClipboard()
  if (isWindowReady) window?.webContents.send("clipboard-text", found)
  else waiting = found
  showWindow()
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }))
  tray.setToolTip(shortcut ? `ClickBuddy (${shortcut.replace("Control", "Ctrl")})` : "ClickBuddy")
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Open ClickBuddy", click: showWindow },
      { type: "separator" },
      { label: "Quit", click: () => app.quit() },
    ])
  )
  tray.on("click", showWindow)
}

/** Serves the window's own files, and nothing outside their folder. */
function serveUi() {
  const types: Record<string, string> = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".png": "image/png",
    ".woff2": "font/woff2",
  }
  protocol.handle(SCHEME, async (request) => {
    const file = path.normalize(path.join(UI_DIR, decodeURIComponent(new URL(request.url).pathname)))
    const type = types[path.extname(file)]
    if (!type || !file.startsWith(UI_DIR + path.sep)) return new Response(null, { status: 404 })
    try {
      return new Response(new Uint8Array(await readFile(file)), {
        headers: {
          "Content-Type": type,
          "Content-Security-Policy":
            "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'",
        },
      })
    } catch {
      return new Response(null, { status: 404 })
    }
  })
}

function handleMessages() {
  ipcMain.handle("status", getStatus)
  ipcMain.handle("service:set", async (_event, service: Service) => {
    await updateSettings({ service })
    return getStatus()
  })
  ipcMain.handle("gemini-key:save", async (_event, key: string) => {
    try {
      const geminiKey = key.trim()
      await checkGeminiKey(geminiKey)
      await updateSettings({ geminiKey, service: "google" })
      return { status: await getStatus() }
    } catch (error) {
      return { error: describeError(error) }
    }
  })
  ipcMain.handle("gemini-key:remove", async () => {
    await updateSettings({ geminiKey: undefined, service: undefined })
    return getStatus()
  })
  ipcMain.handle("chats:list", () => listChats())
  ipcMain.handle("chats:get", (_event, id) => getChat(id))
  ipcMain.handle("chats:save", (_event, chat) => saveChat(chat))
  ipcMain.handle("chats:delete", (_event, id) => deleteChat(id))
  ipcMain.handle("chats:delete-all", () => deleteAllChats())
  ipcMain.on("hide", () => window?.hide())
  ipcMain.on("window-ready", (event) => {
    isWindowReady = true
    if (waiting) event.sender.send("clipboard-text", waiting)
    waiting = undefined
  })
  ipcMain.on("generate", (_event, id, request) => void reply(id, request))
  ipcMain.on("stop", (_event, id) => replies.get(id)?.abort())
}

async function getStatus(): Promise<AppStatus> {
  return {
    service: await getService(),
    hasGeminiKey: Boolean((await getSettings()).geminiKey),
    hasClaudeCode: findClaudeCode() !== undefined,
    shortcut: shortcut?.replace("Control", "Ctrl") ?? null,
  }
}

// ---------------------------------------------------------------------------
// Startup
// ---------------------------------------------------------------------------

app.setPath("userData", path.join(HOME_DIR, "app"))
restrictApp()
protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true } },
])

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on("second-instance", showWindow)
  app.on("before-quit", () => {
    isQuitting = true
  })
  app.on("will-quit", () => {
    globalShortcut.unregisterAll()
    for (const cancel of replies.values()) cancel.abort()
  })
  void app.whenReady().then(() => {
    restrictSession(session.defaultSession, SCHEME)
    serveUi()
    handleMessages()
    shortcut = SHORTCUTS.find((keys) => globalShortcut.register(keys, onShortcut)) ?? null
    window = createWindow()
    createTray()
    if (!process.argv.includes("--hidden")) window.once("ready-to-show", showWindow)
  })
}

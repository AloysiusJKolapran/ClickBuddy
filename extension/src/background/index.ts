import { handleGeneratePort } from "@/background/generate"
import { migrateLegacyKeys } from "@/lib/api-keys"
import { openCompanion } from "@/lib/companion"
import { GENERATE_PORT, type BackgroundMessage, type ContentMessage, type OpenAskReply } from "@/lib/messaging"
import { migrateLegacyChats } from "@/lib/page-chats"

const MENU_ID = "clickbuddy-ask"

void migrateLegacyChats()
void migrateLegacyKeys()

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Ask ClickBuddy about this",
      contexts: ["selection"],
    })
  })
})

chrome.runtime.onConnect.addListener((port) => {
  if (port.name === GENERATE_PORT) handleGeneratePort(port)
})

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "open-chat") void openOnTab(tab)
  // Registered as a global shortcut, so this fires from any app on the computer.
  if (command === "open-anywhere") void openCompanion()
})

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID) void openOnTab(tab, { text: info.selectionText })
})

/**
 * Opens ClickBuddy on a tab, whatever state the tab is in:
 * 1. normally the content script is there and answers;
 * 2. a tab open since before ClickBuddy was installed/reloaded has none (or a
 *    dead one), so inject it now — activeTab covers this, since every caller
 *    is a direct user action on that tab;
 * 3. where Chrome forbids injection altogether, use the companion window.
 */
async function openOnTab(
  tab: chrome.tabs.Tab | undefined,
  opts: {
    text?: string
    readPage?: boolean
    /** How long to give a page that's still loading. */
    waitMs?: number
  } = {}
) {
  const { text, readPage } = opts
  const message: ContentMessage = { type: "open-ask", text, readPage }
  if (tab?.id !== undefined) {
    const reply =
      (await tellTopFrame<OpenAskReply>(tab.id, message, opts.waitMs)) ??
      (await injectAndTell<OpenAskReply>(tab.id, message))
    if (reply) {
      if (!opts.readPage) {
        const share: ContentMessage = {
          type: "share-selection",
          after: reply.selectedAt,
          text: opts.text,
        }
        chrome.tabs.sendMessage(tab.id, share).catch(() => {})
      }
      return
    }
  }
  await openCompanion({
    text: opts.text,
    notice: opts.readPage
      ? "Chrome doesn't let extensions read this page. Copy the part you need and paste it here."
      : undefined,
  })
}

async function reopenPageChat(url: string) {
  const open = (await chrome.tabs.query({})).find((t) => t.url === url)
  if (open?.id !== undefined) {
    await chrome.tabs.update(open.id, { active: true })
    await chrome.windows.update(open.windowId, { focused: true })
    await openOnTab(open)
    return
  }
  const created = await chrome.tabs.create({ url })
  // Keep asking until the page has loaded far enough to answer. (There's no
  // injecting our script here: opening a tab doesn't grant access to it.)
  void openOnTab(created, { waitMs: 20_000 })
}

/** Resolves undefined if nothing answered within `waitMs`. */
async function tellTopFrame<T>(
  tabId: number,
  message: ContentMessage,
  waitMs = 0
): Promise<T | undefined> {
  const deadline = Date.now() + waitMs
  while (true) {
    try {
      const reply = (await chrome.tabs.sendMessage(tabId, message, { frameId: 0 })) as T | undefined
      if (reply) return reply
    } catch {
      // Nobody listening (yet).
    }
    if (Date.now() >= deadline) return undefined
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

async function injectAndTell<T>(tabId: number, message: ContentMessage): Promise<T | undefined> {
  const files = chrome.runtime.getManifest().content_scripts?.[0]?.js
  if (!files) return undefined
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files })
  } catch {
    return undefined
  }
  // The injected file is a loader that imports the real script, so give it a moment.
  return tellTopFrame<T>(tabId, message, 1000)
}

chrome.runtime.onMessage.addListener((message: BackgroundMessage, sender, sendResponse) => {
  const tabId = sender.tab?.id
  switch (message?.type) {
    case "open-options":
      // Not openOptionsPage(): creating the tab directly can't fail on a
      // manifest options_page/options_ui quirk.
      void chrome.tabs.create({ url: chrome.runtime.getURL("options.html") })
      return
    case "open-home": {
      const query = message.chatId ? `?open=${encodeURIComponent(message.chatId)}` : ""
      void chrome.tabs.create({ url: chrome.runtime.getURL(`chat.html${query}`) })
      return
    }
    case "get-tab-id":
      sendResponse({ tabId })
      return
    case "open-active-tab":
      chrome.tabs
        .query({ active: true, lastFocusedWindow: true })
        .then(([tab]) => openOnTab(tab, { readPage: message.readPage }))
        .finally(() => sendResponse(true))
      return true
    case "reopen-page-chat":
      reopenPageChat(message.url).finally(() => sendResponse(true))
      return true
    case "open-companion":
      openCompanion().finally(() => sendResponse(true))
      return true
    case "frame-session": {
      if (tabId === undefined || sender.frameId === undefined) return
      const { selectionId, text, actionId, editable } = message
      const forward: ContentMessage = {
        type: "open-frame-session",
        frameId: sender.frameId,
        selectionId,
        text,
        actionId,
        editable,
      }
      void tellTopFrame(tabId, forward)
      return
    }
    case "frame-insert": {
      if (tabId === undefined) return
      const { selectionId, text } = message
      const insert: ContentMessage = { type: "insert", selectionId, text }
      chrome.tabs
        .sendMessage(tabId, insert, { frameId: message.frameId })
        .then(sendResponse, () => sendResponse(false))
      return true
    }
  }
})

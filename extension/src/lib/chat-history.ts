import { getRecentPageChats, type PageChat } from "@/lib/page-chats"
import { sendOpenAskToTab } from "@/lib/messaging"

export { getRecentPageChats }
export type { PageChat }

/** Switches to a tab already open at this chat's page, or opens a new one — then tells it to show the sidebar (which restores that page's history automatically). */
export function reopenChat(chat: PageChat) {
  chrome.tabs.query({}, (tabs) => {
    const match = tabs.find((t) => t.url === chat.url)
    if (match?.id !== undefined) {
      chrome.tabs.update(match.id, { active: true })
      if (match.windowId !== undefined) chrome.windows.update(match.windowId, { focused: true })
      sendOpenAskToTab(match.id)
      return
    }

    chrome.tabs.create({ url: chat.url }, (created) => {
      const tabId = created.id
      if (tabId === undefined) return
      function onUpdated(updatedTabId: number, info: chrome.tabs.OnUpdatedInfo) {
        if (updatedTabId === tabId && info.status === "complete") {
          chrome.tabs.onUpdated.removeListener(onUpdated)
          sendOpenAskToTab(tabId)
        }
      }
      chrome.tabs.onUpdated.addListener(onUpdated)
    })
  })
}

export function relativeTime(timestamp: number): string {
  const minutes = Math.floor((Date.now() - timestamp) / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

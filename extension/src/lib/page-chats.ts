import type { ChatMessage, ProviderId } from "@/lib/types"

export interface PageChat {
  provider: ProviderId
  messages: ChatMessage[]
  updatedAt: number
}

type PageChats = Record<string, PageChat>

const STORAGE_KEY = "clickbuddy:pageChats"
// Local storage persists across restarts, so cap how many pages' chats we
// keep — oldest (by last activity) gets evicted once the cap is hit.
const MAX_PAGE_CHATS = 30

/** Normalizes a page URL to a stable key — same page, different query string/hash, is still "the same page". */
export function pageKey(url: string): string {
  try {
    const u = new URL(url)
    return u.origin + u.pathname
  } catch {
    return url
  }
}

function getAll(): Promise<PageChats> {
  return new Promise((resolve) => {
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      resolve((result[STORAGE_KEY] as PageChats) ?? {})
    })
  })
}

export async function getPageChat(url: string): Promise<PageChat | undefined> {
  const all = await getAll()
  return all[pageKey(url)]
}

export async function savePageChat(
  url: string,
  chat: Omit<PageChat, "updatedAt">
): Promise<void> {
  const all = await getAll()
  const key = pageKey(url)
  const next: PageChats = { ...all, [key]: { ...chat, updatedAt: Date.now() } }

  const keys = Object.keys(next)
  if (keys.length > MAX_PAGE_CHATS) {
    const oldest = keys.sort((a, b) => next[a].updatedAt - next[b].updatedAt)
    for (const staleKey of oldest.slice(0, keys.length - MAX_PAGE_CHATS)) {
      delete next[staleKey]
    }
  }

  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: next }, () => resolve())
  })
}

import type { ChatMessage, ProviderId } from "@/lib/types"

export interface PageChat {
  provider: ProviderId
  messages: ChatMessage[]
  updatedAt: number
  /** The page's actual URL (not the normalized key) and title, for the popup's chat-history list and for matching/reopening a tab. */
  url: string
  title: string
}

type PageChats = Record<string, PageChat>

const STORAGE_KEY = "clickbuddy:pageChats"
// Local storage persists across restarts, so cap how many entries we keep —
// oldest (by last activity) gets evicted once the cap is hit.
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

// Keyed by tab *and* page — not just the page. Two tabs open on the same
// URL used to share one storage entry, so whichever tab saved last silently
// overwrote the other's conversation. Each tab now gets its own entry, so
// simultaneous tabs on the same page never clobber each other.
function storageKey(tabId: number | string, url: string): string {
  return `${tabId}::${pageKey(url)}`
}

function getAll(): Promise<PageChats> {
  return new Promise((resolve) => {
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      resolve((result[STORAGE_KEY] as PageChats) ?? {})
    })
  })
}

/** Newest-first, one entry per page (the most recently active tab's version) — what the popup's chat-history list shows. */
export async function getRecentPageChats(): Promise<PageChat[]> {
  const all = await getAll()
  const byUrl = new Map<string, PageChat>()
  for (const chat of Object.values(all)) {
    const existing = byUrl.get(chat.url)
    if (!existing || existing.updatedAt < chat.updatedAt) byUrl.set(chat.url, chat)
  }
  return Array.from(byUrl.values()).sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getPageChat(
  tabId: number | string,
  url: string
): Promise<PageChat | undefined> {
  const all = await getAll()
  const ownEntry = all[storageKey(tabId, url)]
  if (ownEntry) return ownEntry

  // This tab hasn't chatted on this page yet — seed from whichever tab most
  // recently did, so revisiting a page later still continues where you left
  // off. From here on this tab's entry is separate, so it can diverge
  // (or just sit alongside another open tab on the same page) without
  // touching that other tab's saved history.
  const key = pageKey(url)
  const suffix = `::${key}`
  return Object.entries(all)
    .filter(([k]) => k.endsWith(suffix))
    .map(([, v]) => v)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0]
}

export async function savePageChat(
  tabId: number | string,
  url: string,
  title: string,
  chat: Omit<PageChat, "updatedAt" | "url" | "title">
): Promise<void> {
  const all = await getAll()
  const key = storageKey(tabId, url)
  const next: PageChats = { ...all, [key]: { ...chat, url, title, updatedAt: Date.now() } }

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

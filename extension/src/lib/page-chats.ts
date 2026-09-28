import type { ChatMessage, ProviderId } from "@/lib/types"

export interface PageChat {
  provider: ProviderId
  messages: ChatMessage[]
  updatedAt: number
  /** Absent for a standalone chat started from the Home page (not tied to any page). */
  url?: string
  title: string
}

type PageChats = Record<string, PageChat>

const STORAGE_KEY = "clickbuddy:pageChats"
// Local storage persists across restarts, so cap how many entries we keep —
// oldest (by last activity) gets evicted once the cap is hit. Raised from
// the original 30 since archived + standalone chats now share this same
// bucket alongside the live tab-scoped ones.
const MAX_ENTRIES = 60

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
export function tabScopedKey(tabId: number | string, url: string): string {
  return `${tabId}::${pageKey(url)}`
}

function getAll(): Promise<PageChats> {
  return new Promise((resolve) => {
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      resolve((result[STORAGE_KEY] as PageChats) ?? {})
    })
  })
}

function setAll(next: PageChats): Promise<void> {
  const keys = Object.keys(next)
  if (keys.length > MAX_ENTRIES) {
    const oldest = keys.sort((a, b) => next[a].updatedAt - next[b].updatedAt)
    for (const staleKey of oldest.slice(0, keys.length - MAX_ENTRIES)) {
      delete next[staleKey]
    }
  }
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: next }, () => resolve())
  })
}

/** Every saved conversation — tab-scoped, archived, and standalone alike — newest first. What the Home page's history list shows. */
export async function getAllChats(): Promise<Array<PageChat & { id: string }>> {
  const all = await getAll()
  return Object.entries(all)
    .map(([id, chat]) => ({ id, ...chat }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getChat(id: string): Promise<PageChat | undefined> {
  const all = await getAll()
  return all[id]
}

export async function saveChat(
  id: string,
  title: string,
  chat: Omit<PageChat, "updatedAt" | "title" | "url">,
  url?: string
): Promise<void> {
  const all = await getAll()
  await setAll({ ...all, [id]: { ...chat, title, url, updatedAt: Date.now() } })
}

export async function deleteChat(id: string): Promise<void> {
  const all = await getAll()
  if (!(id in all)) return
  const next = { ...all }
  delete next[id]
  await setAll(next)
}

/** Newest-first, one entry per page (the most recently active tab's version) — what the popup's compact chat-history list shows. */
export async function getRecentPageChats(): Promise<PageChat[]> {
  const all = await getAllChats()
  const byUrl = new Map<string, PageChat>()
  for (const chat of all) {
    if (!chat.url) continue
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
  const ownEntry = all[tabScopedKey(tabId, url)]
  if (ownEntry) return ownEntry

  // This tab hasn't chatted on this page yet — seed from whichever *other
  // live* tab most recently did, so revisiting a page later still continues
  // where you left off. Archived/standalone entries use a different key
  // scheme entirely, so an explicitly-closed conversation never auto-
  // resurfaces this way — that's the point of archiving it.
  const suffix = `::${pageKey(url)}`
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
  await saveChat(tabScopedKey(tabId, url), title, chat, url)
}

/**
 * Called on an explicit Close: archives the conversation under its own
 * permanent id (so it's still visible from the Home page) and clears this
 * tab's *live* slot, so the next time the sidebar opens on this page it
 * starts fresh instead of auto-restoring what was just closed.
 */
export async function archiveAndClearTabChat(
  tabId: number | string,
  url: string
): Promise<void> {
  const all = await getAll()
  const liveKey = tabScopedKey(tabId, url)
  const entry = all[liveKey]
  if (!entry || entry.messages.length === 0) return

  const archiveKey = `archived:${Date.now()}:${Math.random().toString(36).slice(2)}`
  const next = { ...all, [archiveKey]: entry }
  delete next[liveKey]
  await setAll(next)
}

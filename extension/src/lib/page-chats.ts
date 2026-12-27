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

// Each chat is its own storage entry. They used to share a single one, which
// meant every message rewrote all of them — and Chrome then delivered that
// entire blob to every open tab listening for storage changes.
const CHAT_PREFIX = "clickbuddy:chat:"
const LEGACY_KEY = "clickbuddy:pageChats"
// Local storage persists across restarts, so cap how many chats we keep —
// the least recently active are evicted beyond this.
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

async function chatIds(): Promise<string[]> {
  // getKeys avoids loading every conversation, but only exists in Chrome 130+.
  const keys = chrome.storage.local.getKeys
    ? await chrome.storage.local.getKeys()
    : Object.keys(await chrome.storage.local.get(null))
  return keys.filter((k) => k.startsWith(CHAT_PREFIX)).map((k) => k.slice(CHAT_PREFIX.length))
}

async function getMany(ids: string[]): Promise<PageChats> {
  if (ids.length === 0) return {}
  const stored = await chrome.storage.local.get(ids.map((id) => CHAT_PREFIX + id))
  return Object.fromEntries(
    Object.entries(stored).map(([k, chat]) => [k.slice(CHAT_PREFIX.length), chat as PageChat])
  )
}

async function evictOldest(keep: number) {
  const ids = await chatIds()
  if (ids.length <= keep) return
  const all = await getMany(ids)
  const oldest = ids.sort((a, b) => all[a].updatedAt - all[b].updatedAt)
  await chrome.storage.local.remove(
    oldest.slice(0, ids.length - keep).map((id) => CHAT_PREFIX + id)
  )
}

async function put(id: string, chat: PageChat) {
  const entry = { [CHAT_PREFIX + id]: chat }
  try {
    await chrome.storage.local.set(entry)
  } catch {
    // Out of storage: make room by dropping the oldest half, then retry once.
    await evictOldest(MAX_ENTRIES / 2)
    await chrome.storage.local.set(entry)
  }
}

/** Splits chats saved by older versions (one shared entry) into one entry
 * each. Never overwrites a chat that already exists in the new layout. */
export async function migrateLegacyChats(): Promise<void> {
  const stored = await chrome.storage.local.get(LEGACY_KEY)
  const legacy = stored[LEGACY_KEY] as PageChats | undefined
  if (!legacy) return
  const existing = new Set(await chatIds())
  const moved = Object.entries(legacy).filter(
    ([id, chat]) => !existing.has(id) && chat.messages.length > 0
  )
  const entries = Object.fromEntries(moved.map(([id, chat]) => [CHAT_PREFIX + id, chat]))
  try {
    // Write before removing, so being interrupted in between loses nothing.
    await chrome.storage.local.set(entries)
    await chrome.storage.local.remove(LEGACY_KEY)
  } catch {
    // Both copies don't fit in the quota at once, so the old one has to go first.
    await chrome.storage.local.remove(LEGACY_KEY)
    try {
      await chrome.storage.local.set(entries)
    } catch (error) {
      await chrome.storage.local.set({ [LEGACY_KEY]: legacy })
      throw error
    }
  }
}

/** Every saved conversation — tab-scoped, archived, and standalone alike — newest first. What the Home page's history list shows. */
export async function getAllChats(): Promise<Array<PageChat & { id: string }>> {
  const all = await getMany(await chatIds())
  return Object.entries(all)
    .map(([id, chat]) => ({ id, ...chat }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

/** True for a chat that was closed: it lives on the Home page only, not on its web page. */
export function isArchived(id: string): boolean {
  return id.startsWith("archived:")
}

export async function getChat(id: string): Promise<PageChat | undefined> {
  return (await getMany([id]))[id]
}

// Eviction has to look at every chat, so it only runs when this page adds one.
const knownIds = new Set<string>()

export async function saveChat(
  id: string,
  title: string,
  chat: Omit<PageChat, "updatedAt" | "title" | "url">,
  url?: string
): Promise<void> {
  await put(id, { ...chat, title, url, updatedAt: Date.now() })
  if (!knownIds.has(id)) {
    knownIds.add(id)
    await evictOldest(MAX_ENTRIES)
  }
}

export async function deleteChat(id: string): Promise<void> {
  await chrome.storage.local.remove(CHAT_PREFIX + id)
}

/** Newest-first, one entry per page (the most recently active tab's version) — what the popup's compact chat-history list shows. */
export async function getRecentPageChats(): Promise<Array<PageChat & { id: string }>> {
  const byUrl = new Map<string, PageChat & { id: string }>()
  for (const chat of await getAllChats()) {
    if (chat.url && !byUrl.has(chat.url)) byUrl.set(chat.url, chat)
  }
  return [...byUrl.values()]
}

export async function getPageChat(
  tabId: number | string,
  url: string
): Promise<PageChat | undefined> {
  const own = await getChat(tabScopedKey(tabId, url))
  if (own) return own

  // This tab hasn't chatted on this page yet — seed from whichever *other
  // live* tab most recently did, so revisiting a page later still continues
  // where you left off. Archived/standalone chats use a different id scheme,
  // so an explicitly closed conversation never resurfaces this way.
  const suffix = `::${pageKey(url)}`
  const candidates = await getMany((await chatIds()).filter((id) => id.endsWith(suffix)))
  return Object.values(candidates).sort((a, b) => b.updatedAt - a.updatedAt)[0]
}

/**
 * Called on Close and New chat: files the conversation under its own
 * permanent id (so it's still on the Home page) and clears this tab's live
 * slot, so ClickBuddy next opens here with a fresh chat. Takes the
 * conversation from the caller rather than from storage, which may not have
 * caught up with the latest message yet.
 */
export async function archiveTabChat(
  tabId: number | string,
  url: string,
  title: string,
  chat: Omit<PageChat, "updatedAt" | "url" | "title">
): Promise<void> {
  if (chat.messages.length > 0) {
    const archiveId = `archived:${Date.now()}:${Math.random().toString(36).slice(2)}`
    await saveChat(archiveId, title, chat, url)
  }
  await deleteChat(tabScopedKey(tabId, url))
}

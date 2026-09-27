import type { ProviderId } from "@/lib/types"

export type ApiKeys = Partial<Record<ProviderId, string>>

// chrome.storage.local (not .sync) so keys never leave this device via
// Chrome's account sync.
const STORAGE_KEY = "clickbuddy:apiKeys"

export function getApiKeys(): Promise<ApiKeys> {
  return new Promise((resolve) => {
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      resolve((result[STORAGE_KEY] as ApiKeys) ?? {})
    })
  })
}

export async function getApiKey(provider: ProviderId): Promise<string | undefined> {
  const keys = await getApiKeys()
  return keys[provider]
}

export async function setApiKey(provider: ProviderId, key: string): Promise<void> {
  const keys = await getApiKeys()
  const trimmed = key.trim()
  const next: ApiKeys = { ...keys }
  if (trimmed) {
    next[provider] = trimmed
  } else {
    delete next[provider]
  }
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: next }, () => resolve())
  })
}

/** Notifies `callback` whenever saved API keys change (e.g. saved from the options page while a sidebar is open). */
export function onApiKeysChanged(callback: (keys: ApiKeys) => void): () => void {
  function listener(changes: Record<string, chrome.storage.StorageChange>, area: string) {
    if (area !== "local" || !changes[STORAGE_KEY]) return
    callback((changes[STORAGE_KEY].newValue as ApiKeys) ?? {})
  }
  chrome.storage.onChanged.addListener(listener)
  return () => chrome.storage.onChanged.removeListener(listener)
}

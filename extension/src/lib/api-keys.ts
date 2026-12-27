import { getProviderSettings, replaceProviderSettings } from "@/lib/settings"
import type { ProviderId } from "@/lib/types"

// API keys live in the extension's own database rather than chrome.storage.
// Scripts on web pages can read chrome.storage, and Chrome sends them every
// change to it, but they can't open this. Never import this file from
// src/content: there, the same code would open the website's database.
// (The unlimitedStorage permission stops Chrome clearing it on a full disk.)
const DB_NAME = "clickbuddy"
const STORE = "apiKeys"

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

/** Resolves once the change is really saved, not just requested. */
async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = run(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

const readKey = (provider: ProviderId) =>
  withStore<string | undefined>("readonly", (store) => store.get(provider))
const writeKey = (provider: ProviderId, key: string) =>
  withStore("readwrite", (store) => store.put(key, provider))

let migration: Promise<void> | undefined

/** Moves keys saved by version 0.2.0 and earlier out of chrome.storage. */
export function migrateLegacyKeys(): Promise<void> {
  // The lock keeps the worker and an open Settings page from both doing it.
  migration ??= navigator.locks.request("clickbuddy:migrate-keys", moveKeys).catch((error) => {
    migration = undefined
    throw error
  })
  return migration
}

async function moveKeys() {
  const settings = await getProviderSettings()
  const entries = Object.entries(settings) as [ProviderId, { apiKey?: string }][]
  if (!entries.some(([, config]) => config.apiKey)) return
  // Copy every key before removing any, so an interruption loses nothing.
  for (const [provider, { apiKey }] of entries) {
    if (apiKey && !(await readKey(provider))) await writeKey(provider, apiKey)
  }
  await replaceProviderSettings(
    Object.fromEntries(
      Object.entries(settings).map(([id, { model, modelChain }]) => [id, { model, modelChain }])
    )
  )
}

export async function getApiKey(provider: ProviderId): Promise<string | undefined> {
  await migrateLegacyKeys()
  return readKey(provider)
}

export async function saveApiKey(provider: ProviderId, key: string): Promise<void> {
  await migrateLegacyKeys()
  await writeKey(provider, key)
}

export async function deleteApiKey(provider: ProviderId): Promise<void> {
  await migrateLegacyKeys()
  await withStore("readwrite", (store) => store.delete(provider))
}

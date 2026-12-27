import { PROVIDERS, type ProviderId } from "@/lib/types"

/** One connected provider. Its API key is kept apart, in api-keys.ts, because
 * scripts on web pages can read everything here. */
export interface ProviderConfig {
  /** Model id chosen from that provider's live model list; falls back to a default if unset. */
  model?: string
  /** The full fetched model list, in preferred order — used to fall back to another model when the chosen one is overloaded. */
  modelChain?: string[]
}

export type ProviderSettings = Partial<Record<ProviderId, ProviderConfig>>

const STORAGE_KEY = "clickbuddy:providerSettings"
const PROVIDER_LAST_USED_KEY = "clickbuddy:providerLastUsed"

export function getProviderSettings(): Promise<ProviderSettings> {
  return new Promise((resolve) => {
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      resolve((result[STORAGE_KEY] as ProviderSettings) ?? {})
    })
  })
}

export async function getProviderConfig(
  provider: ProviderId
): Promise<ProviderConfig | undefined> {
  const settings = await getProviderSettings()
  return settings[provider]
}

/** The model to actually call: the user's saved choice, or the provider's built-in default. */
export async function getEffectiveModel(provider: ProviderId): Promise<string> {
  const config = await getProviderConfig(provider)
  return config?.model || PROVIDERS.find((p) => p.id === provider)!.defaultModel
}

/** Ordered candidates to try, starting with the effective model, for falling back off an overloaded one. */
export async function getModelChain(provider: ProviderId): Promise<string[]> {
  const config = await getProviderConfig(provider)
  const effective = config?.model || PROVIDERS.find((p) => p.id === provider)!.defaultModel
  const chain = config?.modelChain?.length ? config.modelChain : [effective]
  return [effective, ...chain.filter((id) => id !== effective)]
}

/** Called after a fallback succeeds on a different model than the stored
 * choice — makes that the new default so later turns (including follow-ups
 * in the same conversation) go straight to a model that actually works,
 * instead of re-failing on the broken one every single message. */
export async function promoteEffectiveModel(
  provider: ProviderId,
  model: string
): Promise<void> {
  const config = await getProviderConfig(provider)
  if (!config) return
  await setProviderConfig(provider, { ...config, model })
}

export async function setProviderConfig(
  provider: ProviderId,
  config: ProviderConfig
): Promise<void> {
  await replaceProviderSettings({ ...(await getProviderSettings()), [provider]: config })
}

/** Marks a provider as no longer connected. */
export async function removeProviderConfig(provider: ProviderId): Promise<void> {
  const settings = { ...(await getProviderSettings()) }
  delete settings[provider]
  await replaceProviderSettings(settings)
}

export async function replaceProviderSettings(settings: ProviderSettings): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: settings })
}

/** Notifies `callback` whenever saved provider settings change (e.g. saved from the options page while a sidebar is open). */
export function onProviderSettingsChanged(
  callback: (settings: ProviderSettings) => void
): () => void {
  function listener(changes: Record<string, chrome.storage.StorageChange>, area: string) {
    if (area !== "local" || !changes[STORAGE_KEY]) return
    callback((changes[STORAGE_KEY].newValue as ProviderSettings) ?? {})
  }
  chrome.storage.onChanged.addListener(listener)
  return () => chrome.storage.onChanged.removeListener(listener)
}

export type ProviderLastUsed = Partial<Record<ProviderId, number>>

/** Per-provider "last used" timestamps, so we can pick the most recently
 * used provider that's still actually connected — not just whichever was
 * used last overall, which might no longer have a key saved. */
export function getProviderLastUsed(): Promise<ProviderLastUsed> {
  return new Promise((resolve) => {
    chrome.storage.local.get(PROVIDER_LAST_USED_KEY, (result) => {
      resolve((result[PROVIDER_LAST_USED_KEY] as ProviderLastUsed) ?? {})
    })
  })
}

export async function markProviderUsed(provider: ProviderId): Promise<void> {
  const map = await getProviderLastUsed()
  const next: ProviderLastUsed = { ...map, [provider]: Date.now() }
  return new Promise((resolve) => {
    chrome.storage.local.set({ [PROVIDER_LAST_USED_KEY]: next }, () => resolve())
  })
}

/** The provider to default to: the most recently used one that's still
 * connected, or the first connected provider if none has been used yet, or
 * undefined if nothing is connected at all. */
export function pickDefaultProvider(
  connected: Partial<Record<ProviderId, boolean>>,
  lastUsed: ProviderLastUsed
): ProviderId | undefined {
  const connectedIds = PROVIDERS.map((p) => p.id).filter((id) => connected[id])
  if (connectedIds.length === 0) return undefined
  return connectedIds.reduce((best, id) =>
    (lastUsed[id] ?? -1) > (lastUsed[best] ?? -1) ? id : best
  )
}

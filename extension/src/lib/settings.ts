import { PROVIDERS, type ProviderId } from "@/lib/types"

export interface ProviderConfig {
  apiKey: string
  /** Model id chosen from that provider's live model list; falls back to a default if unset. */
  model?: string
}

export type ProviderSettings = Partial<Record<ProviderId, ProviderConfig>>

// chrome.storage.local (not .sync) so keys never leave this device via
// Chrome's account sync.
const STORAGE_KEY = "clickbuddy:providerSettings"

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

export async function setProviderConfig(
  provider: ProviderId,
  config: ProviderConfig
): Promise<void> {
  const settings = await getProviderSettings()
  const next: ProviderSettings = { ...settings }
  if (config.apiKey.trim()) {
    next[provider] = { apiKey: config.apiKey.trim(), model: config.model }
  } else {
    delete next[provider]
  }
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: next }, () => resolve())
  })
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

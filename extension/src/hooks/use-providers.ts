import { useEffect, useState } from "react"
import {
  getProviderSettings,
  onProviderSettingsChanged,
  type ProviderSettings,
} from "@/lib/settings"
import { PROVIDERS, type ProviderId } from "@/lib/types"

export type ProviderMap<T> = Partial<Record<ProviderId, T>>

export function connectedProviders(settings: ProviderSettings): ProviderMap<boolean> {
  return Object.fromEntries(PROVIDERS.map((p) => [p.id, Boolean(settings[p.id]?.apiKey)]))
}

/** Which providers have a key, and their chosen models — kept live, so saving
 * a key in Settings updates chats that are already open. */
export function useProviders() {
  const [settings, setSettings] = useState<ProviderSettings | null>(null)

  useEffect(() => {
    void getProviderSettings().then(setSettings)
    return onProviderSettingsChanged(setSettings)
  }, [])

  const models: ProviderMap<string> = {}
  for (const { id } of PROVIDERS) {
    const model = settings?.[id]?.model
    if (model) models[id] = model
  }
  return { isLoaded: settings !== null, connected: connectedProviders(settings ?? {}), models }
}

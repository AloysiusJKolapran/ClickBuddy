export type ThemePreference = "system" | "light" | "dark"
export type Corner = "bottom-right" | "bottom-left" | "top-right" | "top-left"

export interface UserPreferences {
  theme: ThemePreference
  /** Used for the Home page's greeting ("Good morning, <name>") — purely cosmetic. */
  displayName: string
  /** Where the floating widget first appears on a fresh page. */
  defaultCorner: Corner
}

const DEFAULTS: UserPreferences = {
  theme: "system",
  displayName: "",
  defaultCorner: "bottom-right",
}

const STORAGE_KEY = "clickbuddy:preferences"

export function getPreferences(): Promise<UserPreferences> {
  return new Promise((resolve) => {
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      resolve({ ...DEFAULTS, ...(result[STORAGE_KEY] as Partial<UserPreferences> | undefined) })
    })
  })
}

export async function setPreferences(
  partial: Partial<UserPreferences>
): Promise<UserPreferences> {
  const current = await getPreferences()
  const next = { ...current, ...partial }
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: next }, () => resolve(next))
  })
}

export function onPreferencesChanged(
  callback: (preferences: UserPreferences) => void
): () => void {
  function listener(changes: Record<string, chrome.storage.StorageChange>, area: string) {
    if (area !== "local" || !changes[STORAGE_KEY]) return
    callback({ ...DEFAULTS, ...(changes[STORAGE_KEY].newValue as Partial<UserPreferences>) })
  }
  chrome.storage.onChanged.addListener(listener)
  return () => chrome.storage.onChanged.removeListener(listener)
}

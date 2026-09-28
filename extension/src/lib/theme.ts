import { useEffect, useState } from "react"
import {
  getPreferences,
  onPreferencesChanged,
  setPreferences,
  type ThemePreference,
} from "@/lib/preferences"

function prefersDark(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)").matches
    : false
}

function resolveIsDark(theme: ThemePreference): boolean {
  if (theme === "dark") return true
  if (theme === "light") return false
  return prefersDark()
}

/** shadcn's dark mode here is purely class-driven (a `.dark` ancestor, via
 * Tailwind's custom "dark" variant) — not automatic prefers-color-scheme —
 * so "system" is applied by us listening for OS theme changes ourselves. */
function applyTheme(root: HTMLElement, theme: ThemePreference) {
  root.classList.toggle("dark", resolveIsDark(theme))
}

/**
 * Drives the dark/light class on whichever root element this surface owns —
 * `document.documentElement` for a normal page (popup/options/Home), or the
 * shadow-root host element for the content script's floating widget (its
 * `:host(.dark)` rule was set up alongside the rest of shadcn's theme).
 * Shared across every surface so the theme preference actually propagates
 * everywhere instead of only wherever the toggle happens to live.
 */
export function useTheme(root: HTMLElement | null) {
  const [theme, setThemeState] = useState<ThemePreference>("system")

  useEffect(() => {
    getPreferences().then((p) => setThemeState(p.theme))
    return onPreferencesChanged((p) => setThemeState(p.theme))
  }, [])

  useEffect(() => {
    if (!root) return
    applyTheme(root, theme)
    if (theme !== "system") return
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const handler = () => applyTheme(root, theme)
    mq.addEventListener("change", handler)
    return () => mq.removeEventListener("change", handler)
  }, [root, theme])

  function setTheme(next: ThemePreference) {
    setThemeState(next)
    void setPreferences({ theme: next })
  }

  return { theme, setTheme }
}

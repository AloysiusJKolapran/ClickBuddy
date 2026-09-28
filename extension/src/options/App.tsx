import { ProviderCard } from "@/options/provider-card"
import { BRAND_ICON_URL } from "@/lib/brand"
import { useTheme } from "@/lib/theme"
import { PROVIDERS } from "@/lib/types"

export function App() {
  useTheme(document.documentElement)
  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6 p-8">
      <div className="flex items-center gap-2 text-lg font-medium">
        <img src={BRAND_ICON_URL} alt="" className="size-6" />
        ClickBuddy Settings
      </div>
      <p className="text-sm text-muted-foreground">
        ClickBuddy calls each provider's official API directly from your browser using
        the key you add below — keys are stored only in this browser profile (
        <code className="text-xs">chrome.storage.local</code>) and are never sent
        anywhere except that provider. Saving a key loads that account's actual
        available models, so you're never stuck with one that's been renamed or
        retired.
      </p>

      <div className="flex flex-col gap-5">
        {PROVIDERS.map((provider) => (
          <ProviderCard key={provider.id} provider={provider} />
        ))}
      </div>

      {/* If this doesn't match the version in extension/src/manifest.ts, this
          tab (or the extension) is running stale code — reload both. */}
      <p className="text-center text-[11px] text-muted-foreground/60">
        ClickBuddy v{chrome.runtime.getManifest().version}
      </p>
    </div>
  )
}

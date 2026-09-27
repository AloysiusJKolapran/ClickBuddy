import { useEffect, useState } from "react"
import { Check, ExternalLink, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getApiKeys, setApiKey, type ApiKeys } from "@/lib/settings"
import { PROVIDERS, type ProviderId } from "@/lib/types"

export function App() {
  const [keys, setKeys] = useState<ApiKeys>({})
  const [savedProvider, setSavedProvider] = useState<ProviderId | null>(null)

  useEffect(() => {
    getApiKeys().then(setKeys)
  }, [])

  async function handleSave(provider: ProviderId) {
    await setApiKey(provider, keys[provider] ?? "")
    setSavedProvider(provider)
    window.setTimeout(() => setSavedProvider((prev) => (prev === provider ? null : prev)), 1500)
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6 p-8">
      <div className="flex items-center gap-2 text-lg font-medium">
        <Sparkles className="size-5 text-primary" />
        ClickBuddy Settings
      </div>
      <p className="text-sm text-muted-foreground">
        ClickBuddy calls each provider's official API directly from your browser using
        the key you add below — keys are stored only in this browser profile (
        <code className="text-xs">chrome.storage.local</code>) and are never sent
        anywhere except that provider.
      </p>

      <div className="flex flex-col gap-5">
        {PROVIDERS.map((provider) => (
          <div key={provider.id} className="flex flex-col gap-1.5 rounded-lg border p-4">
            <div className="flex items-center justify-between">
              <Label htmlFor={`key-${provider.id}`} className="flex items-center gap-2">
                <span className={`size-2 rounded-full ${provider.dotClassName}`} />
                {provider.label}
                <span className="font-normal text-muted-foreground">
                  ({provider.model})
                </span>
              </Label>
              <a
                href={provider.apiKeyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                Get a key <ExternalLink className="size-3" />
              </a>
            </div>
            <div className="flex gap-2">
              <Input
                id={`key-${provider.id}`}
                type="password"
                placeholder="Paste your API key"
                value={keys[provider.id] ?? ""}
                onChange={(e) =>
                  setKeys((prev) => ({ ...prev, [provider.id]: e.target.value }))
                }
                autoComplete="off"
              />
              <Button onClick={() => handleSave(provider.id)} size="sm">
                {savedProvider === provider.id ? <Check className="size-4" /> : "Save"}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

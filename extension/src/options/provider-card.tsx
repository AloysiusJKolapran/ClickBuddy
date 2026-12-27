import { useEffect, useState } from "react"
import { Check, ExternalLink, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { deleteApiKey, getApiKey, saveApiKey } from "@/lib/api-keys"
import { getProviderConfig, removeProviderConfig, setProviderConfig } from "@/lib/settings"
import { listModels, type ModelOption } from "@/lib/provider-api"
import type { ProviderInfo } from "@/lib/types"

type Status = "idle" | "loading" | "saved" | "error"

export function ProviderCard({ provider }: { provider: ProviderInfo }) {
  const [apiKey, setApiKey] = useState("")
  const [models, setModels] = useState<ModelOption[]>([])
  const [selectedModel, setSelectedModel] = useState("")
  const [status, setStatus] = useState<Status>("idle")
  const [error, setError] = useState<string | null>(null)

  // On load: restore the saved key/model, and try refreshing the model list
  // in the background (silently — a since-expired key here shouldn't block
  // the page, the user will see the error next time they hit Save anyway).
  useEffect(() => {
    async function restore() {
      const savedKey = await getApiKey(provider.id)
      if (!savedKey) return
      setApiKey(savedKey)
      setSelectedModel((await getProviderConfig(provider.id))?.model ?? "")
      setModels(await listModels(provider.id, savedKey))
    }
    restore().catch(() => {})
  }, [provider.id])

  async function handleSaveAndFetch() {
    const trimmed = apiKey.trim()
    if (!trimmed) {
      await deleteApiKey(provider.id)
      await removeProviderConfig(provider.id)
      setModels([])
      setSelectedModel("")
      setStatus("idle")
      return
    }

    setStatus("loading")
    setError(null)
    try {
      const fetched = await listModels(provider.id, trimmed)
      setModels(fetched)
      const nextModel = fetched.some((m) => m.id === selectedModel)
        ? selectedModel
        : (fetched[0]?.id ?? "")
      setSelectedModel(nextModel)
      await saveApiKey(provider.id, trimmed)
      await setProviderConfig(provider.id, {
        model: nextModel || undefined,
        modelChain: fetched.map((m) => m.id),
      })
      setStatus("saved")
      window.setTimeout(() => setStatus((s) => (s === "saved" ? "idle" : s)), 1500)
    } catch (err) {
      setStatus("error")
      setError(err instanceof Error ? err.message : "Couldn't reach the provider")
    }
  }

  async function handleModelChange(modelId: string) {
    setSelectedModel(modelId)
    if (apiKey.trim()) {
      await setProviderConfig(provider.id, {
        model: modelId,
        modelChain: models.map((m) => m.id),
      })
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-4">
      <div className="flex items-center justify-between">
        <Label htmlFor={`key-${provider.id}`} className="flex items-center gap-2">
          <span className={`size-2 rounded-full ${provider.dotClassName}`} />
          {provider.label}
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
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          autoComplete="off"
        />
        <Button onClick={handleSaveAndFetch} size="sm" disabled={status === "loading"}>
          {status === "loading" && <Loader2 className="size-4 animate-spin" />}
          {status === "saved" && <Check className="size-4" />}
          Save
        </Button>
      </div>

      {status === "error" && error && <p className="text-xs text-destructive">{error}</p>}

      {models.length > 0 && (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`model-${provider.id}`} className="text-xs text-muted-foreground">
            Model ({models.length} available)
          </Label>
          <select
            id={`model-${provider.id}`}
            value={selectedModel}
            onChange={(e) => handleModelChange(e.target.value)}
            className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  )
}

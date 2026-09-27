import { KeyRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { openOptionsPage } from "@/lib/messaging"
import type { ProviderInfo } from "@/lib/types"

export function ConnectProviderPrompt({ provider }: { provider: ProviderInfo }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <KeyRound className="size-7 text-muted-foreground" />
      <div className="space-y-1">
        <p className="text-sm font-medium">Connect {provider.label}</p>
        <p className="text-xs text-muted-foreground">
          Add a {provider.label} API key in Settings to get real answers from{" "}
          {provider.model}.
        </p>
      </div>
      <Button size="sm" onClick={openOptionsPage}>
        Open Settings
      </Button>
    </div>
  )
}

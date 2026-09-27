import { LogIn, RotateCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PROVIDER_AUTH } from "@/lib/auth"
import type { ProviderInfo } from "@/lib/types"

export function SignInPrompt({
  provider,
  checking,
  onRetry,
}: {
  provider: ProviderInfo
  checking: boolean
  onRetry: () => void
}) {
  const loginUrl = PROVIDER_AUTH[provider.id].loginUrl

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <LogIn className="size-7 text-muted-foreground" />
      <div className="space-y-1">
        <p className="text-sm font-medium">Sign in to {provider.label}</p>
        <p className="text-xs text-muted-foreground">
          ClickBuddy uses your existing {provider.label} session in this browser — we
          didn't find one, or it's expired. Sign in, then retry.
        </p>
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={() =>
            window.open(loginUrl, "_blank", "noopener,noreferrer")
          }
        >
          Sign in to {provider.label}
        </Button>
        <Button size="sm" variant="outline" onClick={onRetry} disabled={checking}>
          <RotateCw className={checking ? "size-3.5 animate-spin" : "size-3.5"} />
          Retry
        </Button>
      </div>
    </div>
  )
}

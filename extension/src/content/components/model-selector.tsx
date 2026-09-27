import { Check, ChevronDown } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PROVIDERS, type ProviderId } from "@/lib/types"
import { cn } from "@/lib/utils"

function StatusDot({ connected }: { connected: boolean | undefined }) {
  return (
    <span
      className={cn(
        "size-1.5 rounded-full",
        connected === true && "bg-emerald-500",
        connected === false && "bg-muted-foreground/40",
        connected === undefined && "bg-muted-foreground/20"
      )}
      title={connected ? "API key connected" : "No API key saved"}
    />
  )
}

export function ModelSelector({
  value,
  onChange,
  connected,
  modelLabels,
}: {
  value: ProviderId
  onChange: (provider: ProviderId) => void
  connected?: Partial<Record<ProviderId, boolean>>
  /** Overrides the display model name once the user has picked a specific one in Settings. */
  modelLabels?: Partial<Record<ProviderId, string>>
}) {
  const active = PROVIDERS.find((p) => p.id === value) ?? PROVIDERS[0]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium",
          "text-foreground hover:bg-accent hover:text-accent-foreground",
          "transition-colors"
        )}
      >
        <span className={cn("size-1.5 rounded-full", active.dotClassName)} />
        {active.label}
        <ChevronDown className="size-3 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        {PROVIDERS.map((provider) => (
          <DropdownMenuItem
            key={provider.id}
            onClick={() => onChange(provider.id)}
            className="justify-between"
          >
            <span className="flex items-center gap-2">
              <span className={cn("size-1.5 rounded-full", provider.dotClassName)} />
              <span className="flex flex-col">
                <span>{provider.label}</span>
                <span className="text-[10px] text-muted-foreground">
                  {modelLabels?.[provider.id] ?? provider.model}
                </span>
              </span>
            </span>
            <span className="flex items-center gap-1.5">
              <StatusDot connected={connected?.[provider.id]} />
              {provider.id === value && <Check className="size-3.5" />}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

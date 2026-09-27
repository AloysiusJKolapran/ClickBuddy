import { Check, ChevronDown } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PROVIDERS, type ProviderId } from "@/lib/types"
import { cn } from "@/lib/utils"

export function ModelSelector({
  value,
  onChange,
}: {
  value: ProviderId
  onChange: (provider: ProviderId) => void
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
      <DropdownMenuContent align="start" className="w-48">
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
                  {provider.model}
                </span>
              </span>
            </span>
            {provider.id === value && <Check className="size-3.5" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

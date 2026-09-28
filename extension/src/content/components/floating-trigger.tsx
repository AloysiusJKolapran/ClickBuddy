import { AlignLeft, Lightbulb, StickyNote, MessageCircleQuestion } from "lucide-react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { MASCOT_FACE_URL } from "@/lib/brand"
import { QUICK_ACTIONS, type QuickActionId } from "@/lib/types"
import { cn } from "@/lib/utils"

const ACTION_ICONS: Record<QuickActionId, typeof AlignLeft> = {
  summarize: AlignLeft,
  explain: Lightbulb,
  notes: StickyNote,
  ask: MessageCircleQuestion,
}

export function FloatingTrigger({
  rect,
  onSelectAction,
}: {
  rect: DOMRect
  onSelectAction: (action: QuickActionId) => void
}) {
  // Anchor just above the top-right of the selection, clamped to the viewport.
  const left = Math.min(Math.max(rect.right - 18, 8), window.innerWidth - 44)
  const top = Math.max(rect.top - 46, 8)

  return (
    <div
      className="fixed z-50"
      style={{ left, top }}
      data-clickbuddy-ignore
    >
      <Popover>
        <PopoverTrigger
          className={cn(
            "flex size-9 items-center justify-center rounded-full p-1",
            "bg-background shadow-lg ring-1 ring-foreground/10",
            "transition-transform duration-150 ease-out",
            "hover:scale-110 active:scale-95",
            "animate-in fade-in-0 zoom-in-75"
          )}
          aria-label="Open ClickBuddy actions"
        >
          <img src={MASCOT_FACE_URL} alt="" className="size-full" draggable={false} />
        </PopoverTrigger>
        <PopoverContent
          className="w-56 p-1.5"
          side="bottom"
          align="start"
          sideOffset={8}
        >
          {QUICK_ACTIONS.map((action) => {
            const Icon = ACTION_ICONS[action.id]
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => onSelectAction(action.id)}
                className={cn(
                  "flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left",
                  "hover:bg-accent hover:text-accent-foreground",
                  "transition-colors"
                )}
              >
                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="flex flex-col">
                  <span className="text-sm font-medium">{action.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {action.description}
                  </span>
                </span>
              </button>
            )
          })}
        </PopoverContent>
      </Popover>
    </div>
  )
}

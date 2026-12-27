import { useEffect, useState } from "react"
import {
  AlignLeft,
  Lightbulb,
  Mail,
  MessageCircleQuestion,
  MessageSquareText,
  Reply,
  SpellCheck,
  StickyNote,
  Wand2,
} from "lucide-react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { MASCOT_FACE_URL } from "@/lib/brand"
import {
  DEFAULT_QUICK_ACTIONS_CONFIG,
  getQuickActionsConfig,
  getVisiblePrompts,
  onQuickActionsConfigChanged,
  type PromptDef,
} from "@/lib/quick-actions"
import { cn } from "@/lib/utils"

const ACTION_ICONS: Record<string, typeof AlignLeft> = {
  summarize: AlignLeft,
  explain: Lightbulb,
  improve: Wand2,
  grammar: SpellCheck,
  email: Mail,
  reply: Reply,
  notes: StickyNote,
  ask: MessageCircleQuestion,
}

function useQuickActionsMenu(): PromptDef[] {
  const [prompts, setPrompts] = useState<PromptDef[]>(() =>
    getVisiblePrompts(DEFAULT_QUICK_ACTIONS_CONFIG)
  )
  useEffect(() => {
    getQuickActionsConfig().then((config) => setPrompts(getVisiblePrompts(config)))
    return onQuickActionsConfigChanged((config) => setPrompts(getVisiblePrompts(config)))
  }, [])
  return prompts
}

export function FloatingTrigger({
  rect,
  point,
  onSelectAction,
}: {
  rect: DOMRect
  /** Where the pointer released (mouseup) — anchoring here instead of only
   * the selection's bounding box keeps the trigger near the actual cursor
   * even on a multi-line selection, where `rect` can span far above it. */
  point: { x: number; y: number } | null
  onSelectAction: (action: PromptDef) => void
}) {
  const actions = useQuickActionsMenu()
  // A real gap (~2cm at 96dpi) so the trigger sits visibly near the cursor
  // without covering the text just selected, rather than right on top of it.
  const GAP = 72
  const left = point
    ? Math.min(Math.max(point.x + GAP / 2, 8), window.innerWidth - 44)
    : Math.min(Math.max(rect.right + GAP / 2, 8), window.innerWidth - 44)
  const top = point
    ? Math.min(Math.max(point.y + GAP, 8), window.innerHeight - 44)
    : Math.max(rect.top - GAP, 8)

  return (
    <div className="fixed z-50" style={{ left, top }}>
      <Popover>
        <PopoverTrigger
          className={cn(
            "flex size-9 items-center justify-center rounded-full p-1",
            "bg-background shadow-lg ring-1 ring-foreground/10",
            "transition-transform duration-150 ease-out",
            "hover:scale-110 active:scale-95",
            "animate-in fade-in-0 zoom-in-75 motion-reduce:animate-none"
          )}
          aria-label="Open ClickBuddy actions"
        >
          <img src={MASCOT_FACE_URL} alt="" className="size-full" draggable={false} />
        </PopoverTrigger>
        <PopoverContent
          className="w-56 p-1.5"
          side="bottom"
          align="start"
          collisionPadding={8}
          sideOffset={8}
        >
          {actions.map((action) => {
            const Icon = ACTION_ICONS[action.id] ?? MessageSquareText
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => onSelectAction(action)}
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

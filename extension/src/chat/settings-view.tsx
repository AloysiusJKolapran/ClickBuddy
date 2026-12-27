import { useEffect, useState } from "react"
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Keyboard,
  Layout,
  ListChecks,
  Moon,
  Palette,
  Plus,
  Sun,
  SunMoon,
  Trash2,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { useTheme } from "@/lib/theme"
import { getPreferences, setPreferences, type Corner } from "@/lib/preferences"
import { openOptionsPage } from "@/lib/messaging"
import {
  DEFAULT_QUICK_ACTIONS_CONFIG,
  MAX_VISIBLE,
  getLibrary,
  getQuickActionsConfig,
  onQuickActionsConfigChanged,
  setQuickActionsConfig,
  type PromptDef,
  type QuickActionsConfig,
} from "@/lib/quick-actions"

const CORNERS: { value: Corner; label: string }[] = [
  { value: "top-left", label: "Top left" },
  { value: "top-right", label: "Top right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-right", label: "Bottom right" },
]

const SHORTCUTS = [
  {
    command: "open-chat",
    label: "Open on this page",
    description: "Uses the selected text if there is any.",
  },
  {
    command: "open-anywhere",
    label: "Open from any app",
    description: "Opens ClickBuddy in its own window, as long as Chrome is running.",
  },
]

export function SettingsView() {
  const { theme, setTheme } = useTheme(document.documentElement)
  const [displayName, setDisplayName] = useState("")
  const [defaultCorner, setDefaultCorner] = useState<Corner>("bottom-right")
  const [shortcuts, setShortcuts] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState(false)
  const [quickActions, setQuickActions] = useState<QuickActionsConfig>(
    DEFAULT_QUICK_ACTIONS_CONFIG
  )
  const [newPromptLabel, setNewPromptLabel] = useState("")
  const [newPromptInstruction, setNewPromptInstruction] = useState("")

  useEffect(() => {
    getPreferences().then((p) => {
      setDisplayName(p.displayName)
      setDefaultCorner(p.defaultCorner)
    })
    chrome.commands.getAll((commands) => {
      setShortcuts(Object.fromEntries(commands.map((c) => [c.name ?? "", c.shortcut ?? ""])))
    })
    getQuickActionsConfig().then(setQuickActions)
    return onQuickActionsConfigChanged(setQuickActions)
  }, [])

  async function saveDisplayName() {
    await setPreferences({ displayName: displayName.trim() })
    setSaved(true)
    window.setTimeout(() => setSaved(false), 1500)
  }

  async function updateCorner(corner: Corner) {
    setDefaultCorner(corner)
    await setPreferences({ defaultCorner: corner })
  }

  const library = getLibrary(quickActions)
  const menuPrompts = quickActions.visibleIds
    .map((id) => library.find((p) => p.id === id))
    .filter((p): p is PromptDef => Boolean(p))
  const morePrompts = library.filter((p) => !quickActions.visibleIds.includes(p.id))

  async function moveMenuItem(index: number, direction: -1 | 1) {
    const ids = [...quickActions.visibleIds]
    const target = index + direction
    if (target < 0 || target >= ids.length) return
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    setQuickActions(await setQuickActionsConfig({ visibleIds: ids }))
  }

  async function removeFromMenu(id: string) {
    setQuickActions(
      await setQuickActionsConfig({ visibleIds: quickActions.visibleIds.filter((v) => v !== id) })
    )
  }

  async function addToMenu(id: string) {
    if (quickActions.visibleIds.length >= MAX_VISIBLE) return
    setQuickActions(await setQuickActionsConfig({ visibleIds: [...quickActions.visibleIds, id] }))
  }

  async function addCustomPrompt() {
    const label = newPromptLabel.trim()
    const instruction = newPromptInstruction.trim()
    if (!label || !instruction) return
    const prompt: PromptDef = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      description: "Custom prompt",
      instruction,
      builtin: false,
    }
    setQuickActions(
      await setQuickActionsConfig({ customPrompts: [...quickActions.customPrompts, prompt] })
    )
    setNewPromptLabel("")
    setNewPromptInstruction("")
  }

  async function deleteCustomPrompt(id: string) {
    setQuickActions(
      await setQuickActionsConfig({
        customPrompts: quickActions.customPrompts.filter((p) => p.id !== id),
        visibleIds: quickActions.visibleIds.filter((v) => v !== id),
      })
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-6">
      <h1 className="text-lg font-medium">Settings</h1>

      {/* Theme */}
      <section className="flex flex-col gap-2">
        <Label className="flex items-center gap-1.5 text-sm">
          <Palette className="size-3.5" />
          Appearance
        </Label>
        <div className="flex gap-2">
          {(
            [
              { value: "light" as const, label: "Light", icon: Sun },
              { value: "dark" as const, label: "Dark", icon: Moon },
              { value: "system" as const, label: "System", icon: SunMoon },
            ]
          ).map(({ value, label, icon: Icon }) => (
            <Button
              key={value}
              size="sm"
              variant={theme === value ? "default" : "outline"}
              onClick={() => setTheme(value)}
            >
              <Icon className="size-4" />
              {label}
            </Button>
          ))}
        </div>
      </section>

      <Separator />

      {/* Personalization */}
      <section className="flex flex-col gap-2">
        <Label htmlFor="display-name" className="text-sm">
          Your name
        </Label>
        <p className="text-xs text-muted-foreground">
          Used for the greeting on this Home page ("Good morning, ...") — nothing else.
        </p>
        <div className="flex gap-2">
          <Input
            id="display-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Optional"
            className="max-w-xs"
          />
          <Button size="sm" onClick={saveDisplayName}>
            {saved ? "Saved" : "Save"}
          </Button>
        </div>
      </section>

      <Separator />

      {/* Layout */}
      <section className="flex flex-col gap-2">
        <Label className="flex items-center gap-1.5 text-sm">
          <Layout className="size-3.5" />
          Widget position
        </Label>
        <p className="text-xs text-muted-foreground">
          Which corner the floating ClickBuddy widget first appears in on a page (you can
          always drag it anywhere afterward).
        </p>
        <div className="grid w-fit grid-cols-2 gap-2">
          {CORNERS.map((c) => (
            <Button
              key={c.value}
              size="sm"
              variant={defaultCorner === c.value ? "default" : "outline"}
              onClick={() => updateCorner(c.value)}
            >
              {c.label}
            </Button>
          ))}
        </div>
      </section>

      <Separator />

      {/* Prompts */}
      <section className="flex flex-col gap-3">
        <Label className="flex items-center gap-1.5 text-sm">
          <ListChecks className="size-3.5" />
          Prompts
        </Label>
        <p className="text-xs text-muted-foreground">
          Choose up to {MAX_VISIBLE} prompts to show in the menu that appears when you select
          text on a page — "Ask a question" is always included as the last option.
        </p>

        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            In the menu
          </span>
          {menuPrompts.map((p, i) => (
            <div key={p.id} className="flex items-center gap-1 rounded-md border px-2 py-1.5">
              <span className="min-w-0 flex-1 truncate text-sm">{p.label}</span>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Move up"
                disabled={i === 0}
                onClick={() => moveMenuItem(i, -1)}
              >
                <ChevronUp className="size-3.5" />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Move down"
                disabled={i === menuPrompts.length - 1}
                onClick={() => moveMenuItem(i, 1)}
              >
                <ChevronDown className="size-3.5" />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Remove from menu"
                onClick={() => removeFromMenu(p.id)}
              >
                <X className="size-3.5" />
              </Button>
            </div>
          ))}
          <div className="flex items-center gap-2 rounded-md border border-dashed px-2 py-1.5">
            <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
              Ask a question
            </span>
            <span className="text-[10px] text-muted-foreground">Always shown</span>
          </div>
        </div>

        {morePrompts.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              More prompts
            </span>
            {morePrompts.map((p) => (
              <div key={p.id} className="flex items-center gap-2 rounded-md border px-2 py-1.5">
                <span className="min-w-0 flex-1 truncate text-sm">{p.label}</span>
                {!p.builtin && (
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="Delete prompt"
                    onClick={() => deleteCustomPrompt(p.id)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
                <Button
                  size="xs"
                  variant="outline"
                  disabled={quickActions.visibleIds.length >= MAX_VISIBLE}
                  onClick={() => addToMenu(p.id)}
                >
                  <Plus className="size-3.5" />
                  Add to menu
                </Button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2 rounded-md border border-dashed p-2.5">
          <span className="text-xs font-medium">New custom prompt</span>
          <Input
            value={newPromptLabel}
            onChange={(e) => setNewPromptLabel(e.target.value)}
            placeholder="Name (e.g. Translate to Spanish)"
          />
          <Textarea
            value={newPromptInstruction}
            onChange={(e) => setNewPromptInstruction(e.target.value)}
            placeholder={'Instruction sent to the AI, e.g. "Translate the passage above into Spanish."'}
            className="min-h-16 resize-none text-sm"
            rows={2}
          />
          <Button
            size="sm"
            className="w-fit"
            disabled={!newPromptLabel.trim() || !newPromptInstruction.trim()}
            onClick={addCustomPrompt}
          >
            <Plus className="size-4" />
            Add prompt
          </Button>
        </div>
      </section>

      <Separator />

      {/* Shortcut */}
      <section className="flex flex-col gap-2">
        <Label className="flex items-center gap-1.5 text-sm">
          <Keyboard className="size-3.5" />
          Keyboard shortcuts
        </Label>
        {SHORTCUTS.map(({ command, label, description }) => (
          <div key={command} className="flex items-center gap-3 rounded-md border px-2.5 py-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm">{label}</p>
              <p className="text-xs text-muted-foreground">{description}</p>
            </div>
            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs">
              {shortcuts[command] || "Not set"}
            </span>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">
          Chrome only lets shortcuts be changed from its own settings page, not from here.
        </p>
        <Button
          size="sm"
          variant="outline"
          className="w-fit"
          onClick={() => chrome.tabs.create({ url: "chrome://extensions/shortcuts" })}
        >
          Change shortcuts <ExternalLink className="size-3.5" />
        </Button>
      </section>

      <Separator />

      {/* Models / API keys */}
      <section className="flex flex-col gap-2">
        <Label className="text-sm">Models &amp; API keys</Label>
        <p className="text-xs text-muted-foreground">
          Connect ChatGPT/Claude/Gemini and choose which model each one uses.
        </p>
        <Button size="sm" variant="outline" className="w-fit" onClick={openOptionsPage}>
          Manage API keys &amp; models <ExternalLink className="size-3.5" />
        </Button>
      </section>
    </div>
  )
}

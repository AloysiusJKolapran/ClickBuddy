import { useEffect, useState } from "react"
import { ExternalLink, Keyboard, Layout, Moon, Palette, Sun, SunMoon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { useTheme } from "@/lib/theme"
import { getPreferences, setPreferences, type Corner } from "@/lib/preferences"
import { openOptionsPage } from "@/lib/messaging"

const CORNERS: { value: Corner; label: string }[] = [
  { value: "top-left", label: "Top left" },
  { value: "top-right", label: "Top right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-right", label: "Bottom right" },
]

export function SettingsView() {
  const { theme, setTheme } = useTheme(document.documentElement)
  const [displayName, setDisplayName] = useState("")
  const [defaultCorner, setDefaultCorner] = useState<Corner>("bottom-right")
  const [shortcut, setShortcut] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    getPreferences().then((p) => {
      setDisplayName(p.displayName)
      setDefaultCorner(p.defaultCorner)
    })
    chrome.commands.getAll((commands) => {
      const command = commands.find((c) => c.name === "open-chat")
      setShortcut(command?.shortcut || null)
    })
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

      {/* Shortcut */}
      <section className="flex flex-col gap-2">
        <Label className="flex items-center gap-1.5 text-sm">
          <Keyboard className="size-3.5" />
          Keyboard shortcut
        </Label>
        <p className="text-xs text-muted-foreground">
          {shortcut
            ? `Currently ${shortcut} — opens ClickBuddy using the current selection, or a blank chat if nothing's selected.`
            : "No shortcut is currently set."}{" "}
          Chrome only lets shortcuts be changed from its own settings page, not from here.
        </p>
        <Button
          size="sm"
          variant="outline"
          className="w-fit"
          onClick={() => chrome.tabs.create({ url: "chrome://extensions/shortcuts" })}
        >
          Change shortcut <ExternalLink className="size-3.5" />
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

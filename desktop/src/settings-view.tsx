import { useState } from "react"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { AppStatus, Service } from "../electron/shared"

export function SettingsView({
  status,
  onChange,
  onBack,
}: {
  status: AppStatus
  onChange: (status: AppStatus) => void
  /** Missing until there's something to go back to. */
  onBack?: () => void
}) {
  const choose = async (service: Service) => onChange(await window.clickbuddy.setService(service))

  return (
    <div
      className="flex h-full flex-col"
      onKeyDown={(e) => {
        if (e.key === "Escape") onBack?.()
      }}
    >
      <header className="flex min-h-10 shrink-0 items-center gap-1 border-b px-2 py-1.5">
        {onBack && (
          <Button autoFocus variant="ghost" size="icon-sm" aria-label="Back" onClick={onBack}>
            <ArrowLeft />
          </Button>
        )}
        <h1 className="px-1 text-sm font-medium">Which AI should answer?</h1>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 text-sm">
        <Choice
          title="Google Gemini"
          isSelected={status.service === "google" && status.hasGeminiKey}
          onSelect={status.hasGeminiKey ? () => choose("google") : undefined}
        >
          <GeminiKey status={status} onChange={onChange} />
        </Choice>
        <Choice
          title="Claude Code on this PC"
          isSelected={status.service === "anthropic" && status.hasClaudeCode}
          onSelect={status.hasClaudeCode ? () => choose("anthropic") : undefined}
        >
          <p className="text-muted-foreground">
            {status.hasClaudeCode
              ? "Uses the Claude account you're signed in to, and counts towards its limits. Your text goes to Anthropic."
              : "Claude Code wasn't found on this PC."}
          </p>
        </Choice>
        <p className="text-xs text-muted-foreground">
          Text is sent only when you pick an action or send a message, and only to the AI selected
          here. The makers of ClickBuddy never receive it. Your key and chats are saved encrypted on
          this PC.
        </p>
      </div>
    </div>
  )
}

function Choice({
  title,
  isSelected,
  onSelect,
  children,
}: {
  title: string
  isSelected: boolean
  onSelect?: () => void
  children: React.ReactNode
}) {
  return (
    <section className={cn("rounded-lg border p-3", isSelected && "border-foreground")}>
      <div className="mb-2 flex min-h-7 items-center justify-between gap-2">
        <h2 className="font-medium">{title}</h2>
        {isSelected ? (
          <span className="text-xs text-muted-foreground">In use</span>
        ) : (
          onSelect && (
            <Button size="sm" variant="outline" onClick={onSelect}>
              Use this
            </Button>
          )
        )}
      </div>
      {children}
    </section>
  )
}

function GeminiKey({
  status,
  onChange,
}: {
  status: AppStatus
  onChange: (status: AppStatus) => void
}) {
  const [key, setKey] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isChecking, setIsChecking] = useState(false)

  async function save() {
    setIsChecking(true)
    setError(null)
    try {
      onChange(await window.clickbuddy.saveGeminiKey(key))
      setKey("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "That key didn't work.")
    } finally {
      setIsChecking(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {status.hasGeminiKey ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-muted-foreground">Your key is saved.</p>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => onChange(await window.clickbuddy.removeGeminiKey())}
          >
            Remove key
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <label htmlFor="gemini-key" className="text-muted-foreground">
            API key, from aistudio.google.com/app/apikey
          </label>
          <div className="flex gap-2">
            <input
              id="gemini-key"
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              className="h-8 min-w-0 flex-1 rounded-md border bg-transparent px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button type="submit" disabled={!key.trim() || isChecking}>
              {isChecking ? "Checking…" : "Save"}
            </Button>
          </div>
          {error && (
            <p role="alert" className="break-words text-destructive">
              {error}
            </p>
          )}
        </form>
      )}
      <p className="text-xs text-muted-foreground">
        On Google's free tier, Google can use what you send to improve its products, and people may
        review it. That doesn't apply if billing is on for the key's Google Cloud project.
      </p>
    </div>
  )
}

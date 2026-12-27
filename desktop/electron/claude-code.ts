// Claude, through the Claude Code that's already installed and signed in on
// this PC. ClickBuddy only starts the program: it never sees the sign-in.
import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdir } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { createInterface } from "node:readline"
import type { GenerateEvent, GenerateRequest } from "../src/messaging"
import { app } from "electron"
import { HOME_DIR } from "./paths"

const SILENCE_MS = 60_000
/** An empty folder to run in, so there are no project files around it. */
const WORK_DIR = path.join(HOME_DIR, "empty")

const ARGS = [
  "-p",
  "--model",
  "sonnet",
  "--system-prompt",
  "You are ClickBuddy, a writing and reading assistant. Reply only to the user's latest message.",
  // Text in, text out: it can't run commands, open files, or browse, whatever
  // the text it's given says.
  "--tools",
  "",
  "--strict-mcp-config",
  "--disable-slash-commands",
  "--safe-mode",
  // Claude Code otherwise keeps a readable copy of every conversation.
  "--no-session-persistence",
  "--output-format",
  "stream-json",
  "--include-partial-messages",
  "--verbose",
]

export function findClaudeCode(): string | undefined {
  // Only when run from source, for one's own use: Anthropic asks apps made for
  // other people to use API keys, not their users' Claude sign-ins.
  if (app.isPackaged) return undefined
  return [path.join(os.homedir(), ".local", "bin"), ...(process.env.PATH ?? "").split(path.delimiter)]
    .filter(Boolean)
    .map((dir) => path.join(dir, "claude.exe"))
    .find((file) => existsSync(file))
}

function toPrompt({ systemPrompt, history, userPrompt }: GenerateRequest): string {
  const earlier = history.map((m) => `${m.role === "user" ? "User" : "You"}: ${m.content}`)
  return [
    systemPrompt,
    earlier.length > 0 && `Conversation so far:\n\n${earlier.join("\n\n")}`,
    `User: ${userPrompt}`,
  ]
    .filter(Boolean)
    .join("\n\n")
}

export async function generateWithClaudeCode(
  request: GenerateRequest,
  emit: (event: GenerateEvent) => void,
  cancelled: AbortSignal
): Promise<void> {
  const file = findClaudeCode()
  if (!file) throw new Error("Claude Code isn't installed on this PC.")
  await mkdir(WORK_DIR, { recursive: true })
  if (cancelled.aborted) return

  await new Promise<void>((resolve, reject) => {
    const child = spawn(file, ARGS, {
      cwd: WORK_DIR,
      windowsHide: true,
      env: { ...process.env, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" },
    })
    const stop = () => child.kill()
    cancelled.addEventListener("abort", stop)
    let failure: string | undefined
    let isDone = false
    let details = ""
    let timer: NodeJS.Timeout
    function onActivity() {
      clearTimeout(timer)
      timer = setTimeout(() => {
        failure = "Claude Code stopped responding. Please try again."
        stop()
      }, SILENCE_MS)
    }
    onActivity()

    createInterface({ input: child.stdout }).on("line", (line) => {
      onActivity()
      let message
      try {
        message = JSON.parse(line)
      } catch {
        return
      }
      if (message.type === "stream_event" && message.event.delta?.type === "text_delta") {
        emit({ type: "delta", text: message.event.delta.text })
      } else if (message.type === "result") {
        if (message.is_error) {
          failure = message.result || message.errors?.join("\n") || "Claude Code couldn't answer."
        } else {
          isDone = true
          emit({
            type: "done",
            modelUsed: "Claude",
            truncated: message.stop_reason === "max_tokens",
          })
        }
      }
    })
    child.stderr.on("data", (chunk) => {
      details = (details + chunk).slice(-500)
    })
    child.on("error", (error) => {
      failure ??= error.message
      finish()
    })
    child.on("close", finish)
    function finish() {
      clearTimeout(timer)
      cancelled.removeEventListener("abort", stop)
      if (isDone || cancelled.aborted) resolve()
      else reject(new Error(failure ?? (details.trim() || "Claude Code closed without answering.")))
    }

    // Through stdin, not the command line, which other programs can see.
    child.stdin.on("error", () => {})
    child.stdin.end(toPrompt(request))
  })
}

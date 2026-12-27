import path from "node:path"
import { readEncrypted, writeEncrypted } from "./encrypted-file"
import { HOME_DIR } from "./paths"
import type { Service } from "./shared"

interface Settings {
  service?: Service
  geminiKey?: string
}

const FILE = path.join(HOME_DIR, "settings")

export async function getSettings(): Promise<Settings> {
  return (await readEncrypted<Settings>(FILE)) ?? {}
}

export async function updateSettings(change: Settings): Promise<Settings> {
  const next = { ...(await getSettings()), ...change }
  await writeEncrypted(FILE, next)
  return next
}

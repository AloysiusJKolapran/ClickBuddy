// Saved chats: one encrypted file each.
import { readdir, rm } from "node:fs/promises"
import path from "node:path"
import { readEncrypted, writeEncrypted } from "./encrypted-file"
import { HOME_DIR } from "./paths"
import type { ChatSummary, SavedChat } from "./shared"

const DIR = path.join(HOME_DIR, "chats")
const EXTENSION = ".chat"

function fileFor(id: string): string {
  // Ids become file names, so anything that could point elsewhere is refused.
  if (!/^[\w-]{1,64}$/.test(id)) throw new Error("Invalid chat id")
  return path.join(DIR, id + EXTENSION)
}

export function getChat(id: string): Promise<SavedChat | undefined> {
  return readEncrypted<SavedChat>(fileFor(id))
}

export async function listChats(): Promise<ChatSummary[]> {
  const files = await readdir(DIR).catch(() => [])
  const chats = await Promise.all(
    files.filter((f) => f.endsWith(EXTENSION)).map((f) => readEncrypted<SavedChat>(path.join(DIR, f)))
  )
  return chats
    .filter((chat) => chat !== undefined)
    .map(({ id, title, updatedAt }) => ({ id, title, updatedAt }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export function saveChat(chat: SavedChat): Promise<void> {
  return writeEncrypted(fileFor(chat.id), chat)
}

export async function deleteChat(id: string): Promise<void> {
  await rm(fileFor(id), { force: true })
}

export async function deleteAllChats(): Promise<void> {
  await rm(DIR, { recursive: true, force: true })
}

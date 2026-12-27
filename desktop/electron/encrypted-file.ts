// Files only this Windows account can read, even if they're copied elsewhere.
import { randomUUID } from "node:crypto"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"
import { safeStorage } from "electron"

export async function readEncrypted<T>(file: string): Promise<T | undefined> {
  try {
    return JSON.parse((await safeStorage.decryptStringAsync(await readFile(file))).result) as T
  } catch {
    return undefined
  }
}

export async function writeEncrypted(file: string, value: unknown): Promise<void> {
  // Never fall back to saving readable text.
  if (!(await safeStorage.isAsyncEncryptionAvailable())) throw new Error("Encryption isn't available")
  await mkdir(path.dirname(file), { recursive: true })
  // Written aside first, so a crash can't leave half a file behind.
  const temporary = `${file}.${randomUUID()}`
  await writeFile(temporary, await safeStorage.encryptStringAsync(JSON.stringify(value)))
  await rename(temporary, file)
}

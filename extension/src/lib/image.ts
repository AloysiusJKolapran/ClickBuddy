import type { ImageAttachment } from "@/lib/types"

const MAX_BYTES = 5 * 1024 * 1024 // 5MB — comfortably under every provider's per-image limit

export function fileToImageAttachment(file: File): Promise<ImageAttachment> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Only image files can be attached."))
      return
    }
    if (file.size > MAX_BYTES) {
      reject(new Error("Image is too large (max 5MB)."))
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result as string
      const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1)
      resolve({ mimeType: file.type, base64, dataUrl })
    }
    reader.onerror = () => reject(reader.error ?? new Error("Couldn't read image file."))
    reader.readAsDataURL(file)
  })
}

/** Pulls the first pasted image (e.g. a screenshot from the clipboard) out of a paste event, if any. */
export function imageFromClipboard(items: DataTransferItemList): File | null {
  for (const item of items) {
    if (item.type.startsWith("image/")) {
      return item.getAsFile()
    }
  }
  return null
}

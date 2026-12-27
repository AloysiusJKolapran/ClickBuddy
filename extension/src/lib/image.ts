import type { ImageAttachment } from "@/lib/types"

const MAX_BYTES = 5 * 1024 * 1024 // 5MB — comfortably under every provider's per-image limit

const THUMBNAIL_SIZE = 320

export async function fileToImageAttachment(file: File): Promise<ImageAttachment> {
  if (!file.type.startsWith("image/")) throw new Error("Only image files can be attached.")
  if (file.size > MAX_BYTES) throw new Error("Image is too large (max 5MB).")
  const [dataUrl, thumbnailUrl] = await Promise.all([readAsDataUrl(file), makeThumbnail(file)])
  return {
    mimeType: file.type,
    base64: dataUrl.slice(dataUrl.indexOf(",") + 1),
    thumbnailUrl,
  }
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error("Couldn't read image file."))
    reader.readAsDataURL(blob)
  })
}

/** Chats are saved with their images, so only a small copy is kept — full
 * screenshots would run to megabytes per message. */
async function makeThumbnail(file: File): Promise<string> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error("Couldn't read that image.")
  }
  const scale = Math.min(1, THUMBNAIL_SIZE / Math.max(bitmap.width, bitmap.height))
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(bitmap.width * scale)),
    Math.max(1, Math.round(bitmap.height * scale))
  )
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return readAsDataUrl(await canvas.convertToBlob({ type: "image/webp", quality: 0.8 }))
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

import { useRef, useState } from "react"
import { ImagePlus, SendHorizontal, Square, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { fileToImageAttachment, imageFromClipboard } from "@/lib/image"
import type { ImageAttachment } from "@/lib/types"
import { cn } from "@/lib/utils"

/** A removable "this will be sent too" row above the input. */
export function AttachmentRow({
  children,
  label,
  onRemove,
}: {
  children: React.ReactNode
  label: string
  onRemove: () => void
}) {
  return (
    <div className="flex items-center gap-2 px-3 pt-2 text-xs text-muted-foreground">
      {children}
      <Button variant="ghost" size="icon-xs" aria-label={label} title={label} onClick={onRemove}>
        <X />
      </Button>
    </div>
  )
}

/**
 * The message box. It owns the draft and attached image so that typing only
 * re-renders this, not the whole conversation above it. Give it a new `key`
 * to clear it.
 */
export function Composer({
  isBusy,
  canSendEmpty = false,
  placeholder,
  onSend,
  onStop,
  tools,
  attachments,
  inputRef,
  className,
}: {
  isBusy: boolean
  /** True when something else is attached, so text is optional. */
  canSendEmpty?: boolean
  placeholder: string
  onSend: (text: string, image: ImageAttachment | null) => void
  onStop: () => void
  /** Extra buttons next to the image one. */
  tools?: React.ReactNode
  attachments?: React.ReactNode
  inputRef?: React.Ref<HTMLTextAreaElement>
  className?: string
}) {
  const [draft, setDraft] = useState("")
  const [image, setImage] = useState<ImageAttachment | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const text = draft.trim()
  const canSend = !isBusy && (text !== "" || image !== null || canSendEmpty)

  function send() {
    if (!canSend) return
    onSend(text, image)
    setDraft("")
    setImage(null)
  }

  async function attach(file: File | null | undefined) {
    if (!file) return
    setError(null)
    try {
      setImage(await fileToImageAttachment(file))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't attach that image.")
    }
  }

  return (
    <div className={cn("shrink-0", className)}>
      {error && (
        <p role="alert" className="px-3 pt-2 text-xs text-destructive">
          {error}
        </p>
      )}
      {image && (
        <AttachmentRow label="Remove image" onRemove={() => setImage(null)}>
          <img
            src={image.thumbnailUrl}
            alt=""
            className="size-10 rounded-md object-cover ring-1 ring-foreground/10"
          />
          Image attached
        </AttachmentRow>
      )}
      {attachments}
      <div className="flex items-end gap-1 p-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void attach(e.target.files?.[0])
            e.target.value = ""
          }}
        />
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label="Attach an image"
          title="Attach an image (or paste a screenshot)"
          onClick={() => fileInputRef.current?.click()}
        >
          <ImagePlus />
        </Button>
        {tools}
        <Textarea
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onPaste={(e) => {
            const file = imageFromClipboard(e.clipboardData.items)
            if (!file) return
            e.preventDefault()
            void attach(file)
          }}
          onKeyDown={(e) => {
            // isComposing: Enter is also how IME users confirm a word.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
          placeholder={placeholder}
          aria-label="Message"
          className="max-h-32 min-h-9 resize-none text-sm"
          rows={1}
        />
        {isBusy ? (
          <Button size="icon-lg" aria-label="Stop" title="Stop" className="ml-1" onClick={onStop}>
            <Square className="size-3.5 fill-current" />
          </Button>
        ) : (
          <Button
            size="icon-lg"
            aria-label="Send"
            title="Send"
            className="ml-1"
            disabled={!canSend}
            onClick={send}
          >
            <SendHorizontal />
          </Button>
        )}
      </div>
    </div>
  )
}

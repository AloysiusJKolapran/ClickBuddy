import { useState } from "react"
import { SendHorizontal, Square } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

export function Composer({
  isBusy,
  placeholder,
  onSend,
  onStop,
  inputRef,
}: {
  isBusy: boolean
  placeholder: string
  onSend: (text: string) => void
  onStop: () => void
  inputRef: React.Ref<HTMLTextAreaElement>
}) {
  const [draft, setDraft] = useState("")
  const text = draft.trim()

  function submit() {
    if (isBusy || !text) return
    onSend(text)
    setDraft("")
  }

  return (
    <div className="flex shrink-0 items-end gap-2 border-t p-2.5">
      <Textarea
        ref={inputRef}
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          // isComposing: Enter is also how IME users confirm a word.
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          }
        }}
        placeholder={placeholder}
        aria-label="Message"
        className="max-h-40 min-h-9 resize-none text-sm"
        rows={1}
      />
      {isBusy ? (
        <Button size="icon-lg" aria-label="Stop" title="Stop" onClick={onStop}>
          <Square className="size-3.5 fill-current" />
        </Button>
      ) : (
        <Button size="icon-lg" aria-label="Send" title="Send" disabled={!text} onClick={submit}>
          <SendHorizontal />
        </Button>
      )}
    </div>
  )
}

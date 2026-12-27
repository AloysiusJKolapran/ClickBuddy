import { useCallback, useEffect, useRef, useState } from "react"
import { streamReply, type GenerateRequest } from "@/lib/messaging"
import type { ApiChatMessage, ChatMessage, ImageAttachment, ProviderId } from "@/lib/types"

let counter = 0
/** Unique across reloads too, since restored chats bring their old ids along. */
export function nextMessageId(): string {
  counter += 1
  return `${Date.now().toString(36)}-${counter}-${Math.random().toString(36).slice(2, 7)}`
}

function toApiHistory(messages: ChatMessage[]): ApiChatMessage[] {
  return messages.flatMap((m) =>
    m.role === "user" || m.role === "assistant" ? [{ role: m.role, content: m.content }] : []
  )
}

/** A reply that's still being written. */
export interface LiveReply {
  text: string
  /** What's going on when there's no text yet, e.g. switching models. */
  status?: string
}

export interface SendOptions {
  /** How the turn appears in the chat. */
  message: Omit<ChatMessage, "id" | "role">
  /** What's actually sent, if different from the displayed text. */
  prompt?: string
  systemPrompt: string
  image?: ImageAttachment
  insertable?: boolean
}

interface PendingRequest {
  request: GenerateRequest
  replyId: string
  insertable?: boolean
}

/** One conversation: its messages, the reply in progress, and how to send, stop, and retry. */
export function useChat(provider: ProviderId) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [live, setLive] = useState<LiveReply | null>(null)
  const [lastUsed, setLastUsed] = useState<{ provider: ProviderId; model: string } | null>(null)

  const messagesRef = useRef<ChatMessage[]>([])
  const cancelRef = useRef<(() => void) | null>(null)
  const partialRef = useRef("")
  const pendingRef = useRef<PendingRequest | null>(null)

  const update = useCallback((next: ChatMessage[]) => {
    messagesRef.current = next
    setMessages(next)
  }, [])

  const abort = useCallback(() => {
    cancelRef.current?.()
    cancelRef.current = null
    partialRef.current = ""
    setLive(null)
  }, [])

  useEffect(() => () => cancelRef.current?.(), [])

  const run = useCallback(
    (pending: PendingRequest) => {
      cancelRef.current?.()
      pendingRef.current = pending
      partialRef.current = ""
      setLive({ text: "" })

      // Tokens can arrive far faster than the screen refreshes; painting
      // each one would re-render the markdown hundreds of times a second.
      let frame: number | undefined
      function paint() {
        frame = undefined
        setLive({ text: partialRef.current })
      }

      const cancel = streamReply(pending.request, (event) => {
        switch (event.type) {
          case "status":
            setLive({ text: "", status: event.text })
            return
          case "delta":
            partialRef.current += event.text
            frame ??= requestAnimationFrame(paint)
            return
          case "ping":
            return
        }

        // Finished, one way or the other.
        const added: ChatMessage[] = []
        if (event.type === "done" && event.fellBackFrom) {
          added.push({
            id: nextMessageId(),
            role: "system",
            content: `${event.fellBackFrom} didn't answer — switched to ${event.modelUsed}.`,
          })
        }
        if (partialRef.current) {
          added.push({
            id: pending.replyId,
            role: "assistant",
            content: partialRef.current,
            insertable: pending.insertable && event.type === "done",
            truncated: event.type === "done" && event.truncated,
          })
        }
        if (event.type === "error") {
          added.push({ id: nextMessageId(), role: "error", content: event.error })
        } else {
          setLastUsed({ provider: pending.request.provider, model: event.modelUsed })
        }
        if (frame !== undefined) cancelAnimationFrame(frame)
        cancelRef.current = null
        partialRef.current = ""
        setLive(null)
        update([...messagesRef.current, ...added])
      })
      cancelRef.current = () => {
        cancel()
        if (frame !== undefined) cancelAnimationFrame(frame)
      }
    },
    [update]
  )

  /** Sends a turn and returns the id its reply will have. */
  const send = useCallback(
    ({ message, prompt, systemPrompt, image, insertable }: SendOptions): string => {
      const replyId = nextMessageId()
      const history = toApiHistory(messagesRef.current)
      update([...messagesRef.current, { ...message, id: nextMessageId(), role: "user" }])
      run({
        replyId,
        insertable,
        request: {
          provider,
          systemPrompt,
          history,
          userPrompt: prompt ?? message.content,
          image: image && { mimeType: image.mimeType, base64: image.base64 },
        },
      })
      return replyId
    },
    [provider, run, update]
  )

  /** Stops the reply, keeping whatever has been written so far. */
  const stop = useCallback(() => {
    const text = partialRef.current
    const replyId = pendingRef.current?.replyId ?? nextMessageId()
    abort()
    if (text) update([...messagesRef.current, { id: replyId, role: "assistant", content: text }])
  }, [abort, update])

  /** Re-sends the turn that just failed, on whichever provider is selected now. */
  const retry = useCallback(() => {
    const pending = pendingRef.current
    if (!pending) return
    update(messagesRef.current.filter((m, i, all) => !(m.role === "error" && i === all.length - 1)))
    run({ ...pending, replyId: nextMessageId(), request: { ...pending.request, provider } })
  }, [provider, run, update])

  /** Switches to another conversation (or an empty one). */
  const load = useCallback(
    (next: ChatMessage[]) => {
      abort()
      pendingRef.current = null
      setLastUsed(null)
      update(next)
    },
    [abort, update]
  )

  // A model name from one provider means nothing once another is selected.
  const currentModel = lastUsed?.provider === provider ? lastUsed.model : undefined

  return { messages, live, currentModel, send, stop, retry, load }
}

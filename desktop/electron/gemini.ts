// Gemini, with the user's own key. Requests go straight to Google.
import { isRetryableOnAnotherModel, listModels, streamWithProvider } from "@/lib/provider-api"
import type { GenerateEvent, GenerateRequest } from "../src/messaging"

// The second is lighter, for when the first is overloaded.
const MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite"]
/** Bounds silence, not the length of the reply. */
const SILENCE_MS = 45_000

export async function checkGeminiKey(key: string): Promise<void> {
  await listModels("google", key)
}

export async function generateWithGemini(
  request: GenerateRequest,
  apiKey: string,
  emit: (event: GenerateEvent) => void,
  cancelled: AbortSignal
): Promise<void> {
  for (const [i, model] of MODELS.entries()) {
    const silence = new AbortController()
    const giveUp = () => silence.abort(new Error("Gemini stopped responding. Please try again."))
    let timer = setTimeout(giveUp, SILENCE_MS)
    let hasText = false
    try {
      const { truncated } = await streamWithProvider({
        ...request,
        provider: "google",
        apiKey,
        model,
        signal: AbortSignal.any([cancelled, silence.signal]),
        onActivity: () => {
          clearTimeout(timer)
          timer = setTimeout(giveUp, SILENCE_MS)
        },
        onText: (text) => {
          hasText = true
          emit({ type: "delta", text })
        },
      })
      emit({ type: "done", modelUsed: model, fellBackFrom: i > 0 ? MODELS[0] : undefined, truncated })
      return
    } catch (error) {
      // Once text is showing, starting over would mix two different answers.
      if (cancelled.aborted || hasText || i === MODELS.length - 1) throw error
      if (!isRetryableOnAnotherModel(error)) throw error
    } finally {
      clearTimeout(timer)
    }
  }
}

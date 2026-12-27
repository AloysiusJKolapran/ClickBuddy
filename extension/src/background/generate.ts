import { getApiKey } from "@/lib/api-keys"
import type { GenerateEvent, GenerateRequest } from "@/lib/messaging"
import { isRetryableOnAnotherModel, streamWithProvider } from "@/lib/provider-api"
import { getModelChain, promoteEffectiveModel, removeProviderConfig } from "@/lib/settings"

const MAX_ATTEMPTS = 10

// These bound *silence*, not the length of the reply: any sign of life from
// the provider resets them, so a healthy model writing a long answer is never
// cut off. The last model gets longer because there's nothing to fall back
// to — but under 30s, since Chrome kills a worker whose fetch takes longer
// than that to start responding.
const FIRST_RESPONSE_TIMEOUT_MS = 10_000
const LAST_MODEL_TIMEOUT_MS = 28_000
const STALL_TIMEOUT_MS = 30_000

// Sending on a port keeps the worker alive; without this, a model that thinks
// quietly for 30s would have the worker shut down underneath it.
const KEEPALIVE_MS = 20_000

export function handleGeneratePort(port: chrome.runtime.Port) {
  const cancelled = new AbortController()
  port.onDisconnect.addListener(() => cancelled.abort())

  function emit(event: GenerateEvent) {
    if (!cancelled.signal.aborted) port.postMessage(event)
  }

  port.onMessage.addListener((request: GenerateRequest) => {
    const keepalive = setInterval(() => emit({ type: "ping" }), KEEPALIVE_MS)
    generate(request, emit, cancelled.signal)
      .catch((error: unknown) => emit({ type: "error", error: messageOf(error) }))
      .finally(() => clearInterval(keepalive))
  })
}

async function generate(
  request: GenerateRequest,
  emit: (event: GenerateEvent) => void,
  cancelled: AbortSignal
) {
  const apiKey = await getApiKey(request.provider)
  if (!apiKey) {
    // So the chat offers to connect it again instead of failing every time.
    await removeProviderConfig(request.provider)
    emit({ type: "error", error: "No API key saved for this provider yet." })
    return
  }

  const chain = (await getModelChain(request.provider)).slice(0, MAX_ATTEMPTS)
  let lastError: unknown
  let attempts = 0

  for (const [i, model] of chain.entries()) {
    const isLast = i === chain.length - 1
    attempts += 1
    if (i > 0) emit({ type: "status", text: `Trying ${model}…` })

    const attempt = new AbortController()
    const onCancel = () => attempt.abort()
    cancelled.addEventListener("abort", onCancel)
    let timer = setTimeout(
      () => attempt.abort(),
      isLast ? LAST_MODEL_TIMEOUT_MS : FIRST_RESPONSE_TIMEOUT_MS
    )
    let hasText = false

    try {
      const { truncated } = await streamWithProvider({
        ...request,
        apiKey,
        model,
        signal: attempt.signal,
        onActivity: () => {
          clearTimeout(timer)
          timer = setTimeout(() => attempt.abort(), STALL_TIMEOUT_MS)
        },
        onText: (text) => {
          hasText = true
          emit({ type: "delta", text })
        },
      })
      const fellBackFrom = i > 0 ? chain[0] : undefined
      // So the next message goes straight to the model that works.
      if (fellBackFrom) void promoteEffectiveModel(request.provider, model)
      emit({ type: "done", modelUsed: model, fellBackFrom, truncated })
      return
    } catch (error) {
      if (cancelled.aborted) return
      const timedOut = attempt.signal.aborted
      lastError = timedOut ? new Error(`${model} took too long to respond`) : error
      // Once text is on screen, restarting on another model would splice two
      // different answers together — report it instead. And errors like a bad
      // key would fail identically on every model.
      if (hasText || (!timedOut && !isRetryableOnAnotherModel(error))) break
    } finally {
      clearTimeout(timer)
      cancelled.removeEventListener("abort", onCancel)
    }
  }

  emit({
    type: "error",
    error:
      attempts > 1
        ? `Tried ${attempts} models and none could answer. If this keeps happening, re-save your API key in Settings to refresh the model list. Last error: ${messageOf(lastError)}`
        : messageOf(lastError),
  })
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Request failed"
}

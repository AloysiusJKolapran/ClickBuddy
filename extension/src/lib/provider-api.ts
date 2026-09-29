import type { ApiChatMessage, ProviderId } from "@/lib/types"

export interface GenerateParams {
  provider: ProviderId
  apiKey: string
  model: string
  systemPrompt: string
  /** Prior turns, oldest first — excludes the new user message. */
  history: ApiChatMessage[]
  userPrompt: string
  /** Attached to this request only — history never carries images (token cost). */
  image?: { mimeType: string; base64: string }
  /** Lets the caller abandon this specific request (e.g. a per-model timeout
   * while falling back through a chain) without waiting for it to settle. */
  signal?: AbortSignal
}

export interface ModelOption {
  id: string
  label: string
}

/** Carries the HTTP status so callers can tell an overloaded/rate-limited
 * model (worth retrying on a different model) apart from e.g. a bad key. */
export class ProviderApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = "ProviderApiError"
    this.status = status
  }
}

const OVERLOAD_STATUS = new Set([429, 500, 502, 503, 504, 529])
// Two different reasons a model is worth abandoning for the next one in the
// chain: genuinely overloaded/rate-limited (transient), or this specific
// model just doesn't support the request shape we always send — system
// prompt + multi-turn history (permanent for that model, but another one
// will very likely work). Both are cheaper to detect from the error text
// than to keep guessing every restricted model's name ahead of time.
const RETRYABLE_MESSAGE =
  /overloaded?|high demand|capacity|unavailable|rate.?limit|try again|not enabled for this model|not supported for this model|does not support|no longer available|empty response|no response returned|safety filters/i

// Plenty for every quick action and chat reply this extension sends (all
// short-form: summaries, explanations, rewrites, drafts) — capping it bounds
// worst-case latency and cost instead of trusting each provider's default
// (which is usually "whatever fits in the remaining context window").
const MAX_OUTPUT_TOKENS = 1024

export function isRetryableOnAnotherModel(error: unknown): boolean {
  if (!(error instanceof ProviderApiError)) return false
  return OVERLOAD_STATUS.has(error.status) || RETRYABLE_MESSAGE.test(error.message)
}

async function readError(res: Response): Promise<ProviderApiError> {
  try {
    const data = await res.json()
    const message = data?.error?.message || data?.error || `Request failed (${res.status})`
    return new ProviderApiError(message, res.status)
  } catch {
    return new ProviderApiError(`Request failed (${res.status} ${res.statusText})`, res.status)
  }
}

async function generateOpenAI(params: GenerateParams): Promise<string> {
  const userContent = params.image
    ? [
        { type: "text", text: params.userPrompt },
        {
          type: "image_url",
          image_url: { url: `data:${params.image.mimeType};base64,${params.image.base64}` },
        },
      ]
    : params.userPrompt

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    signal: params.signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model: params.model,
      // Bounded the same way as the Anthropic call below — without a cap
      // this provider defaults to the model's full remaining context, which
      // on a runaway/repetitive completion means paying for (and waiting
      // on) far more output than any quick action or chat reply here needs.
      // The reasoning ("o"-series) models reject `max_tokens` outright and
      // need `max_completion_tokens` instead, so the key has to vary by
      // model rather than always being the same field.
      ...(/^o\d/i.test(params.model)
        ? { max_completion_tokens: MAX_OUTPUT_TOKENS }
        : { max_tokens: MAX_OUTPUT_TOKENS }),
      messages: [
        { role: "system", content: params.systemPrompt },
        ...params.history.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: userContent },
      ],
    }),
  })
  if (!res.ok) throw await readError(res)
  const data = await res.json()
  const choice = data.choices?.[0]
  const text = choice?.message?.content ?? ""
  if (!text) {
    const reason = choice?.finish_reason
    throw new ProviderApiError(
      reason ? `No response returned (${reason})` : "Model returned an empty response",
      200
    )
  }
  return text
}

async function generateAnthropic(params: GenerateParams): Promise<string> {
  const userContent = params.image
    ? [
        {
          type: "image",
          source: { type: "base64", media_type: params.image.mimeType, data: params.image.base64 },
        },
        { type: "text", text: params.userPrompt },
      ]
    : params.userPrompt

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal: params.signal,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": params.apiKey,
      "anthropic-version": "2023-06-01",
      // Required for calling the Messages API directly from a browser context.
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: params.model,
      max_tokens: MAX_OUTPUT_TOKENS,
      system: params.systemPrompt,
      messages: [
        ...params.history.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: userContent },
      ],
    }),
  })
  if (!res.ok) throw await readError(res)
  const data = await res.json()
  const text = data.content?.map((block: { text?: string }) => block.text ?? "").join("") ?? ""
  if (!text) {
    const reason = data.stop_reason
    throw new ProviderApiError(
      reason ? `No response returned (${reason})` : "Model returned an empty response",
      200
    )
  }
  return text
}

async function generateGoogle(params: GenerateParams): Promise<string> {
  // Which Gemini models reject `systemInstruction` and/or multi-turn
  // `contents` ("Developer instruction"/"Multiturn chat is not enabled for
  // this model") has changed more than once and isn't reliably predictable
  // from the model list ahead of time. Sidestepping both fields entirely —
  // folding the system prompt, prior turns, and the new message into one
  // flat block of text sent as a single user turn — is the one request
  // shape every model that can answer a prompt at all is able to handle,
  // so this class of error should no longer be possible regardless of
  // which model ends up being used.
  const transcript = params.history
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n\n")
  const promptText = [
    params.systemPrompt,
    transcript && `Conversation so far:\n\n${transcript}`,
    `User: ${params.userPrompt}`,
  ]
    .filter(Boolean)
    .join("\n\n")

  const userParts: Array<{ text?: string; inline_data?: { mime_type: string; data: string } }> = [
    { text: promptText },
  ]
  if (params.image) {
    userParts.push({ inline_data: { mime_type: params.image.mimeType, data: params.image.base64 } })
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${params.model}:generateContent?key=${params.apiKey}`,
    {
      method: "POST",
      signal: params.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        // No maxOutputTokens cap here on purpose: Gemini's "thinking" models
        // count their internal reasoning against that same budget, so a low
        // cap can silently eat the whole thing and come back with an empty
        // response (exactly the class of bug this provider already needed
        // several fixes for) — left unbounded rather than risk reintroducing it.
        contents: [{ role: "user", parts: userParts }],
      }),
    }
  )
  if (!res.ok) throw await readError(res)
  const data = await res.json()
  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? "")
      .join("") ?? ""
  if (!text) {
    const blockReason = data.promptFeedback?.blockReason
    const finishReason = data.candidates?.[0]?.finishReason
    throw new ProviderApiError(
      blockReason
        ? `Blocked by Google's safety filters (${blockReason})`
        : finishReason
          ? `No response returned (${finishReason})`
          : "Model returned an empty response",
      200
    )
  }
  return text
}

export function generateWithProvider(params: GenerateParams): Promise<string> {
  switch (params.provider) {
    case "openai":
      return generateOpenAI(params)
    case "anthropic":
      return generateAnthropic(params)
    case "google":
      return generateGoogle(params)
  }
}

// Only models that can actually answer a chat prompt are useful here — each
// provider's list endpoint also returns embeddings/TTS/image/etc. models, so
// we filter those out rather than showing every id verbatim.

async function listOpenAIModels(apiKey: string): Promise<ModelOption[]> {
  const res = await fetch("https://api.openai.com/v1/models", {
    headers: { Authorization: `Bearer ${apiKey}` },
  })
  if (!res.ok) throw await readError(res)
  const data = await res.json()
  const CHAT_MODEL = /^(gpt-|o\d|chatgpt)/i
  const EXCLUDE = /embedding|whisper|tts|dall-e|moderation|audio|realtime|transcribe|image/i
  return (data.data as Array<{ id: string }>)
    .map((m) => m.id)
    .filter((id) => CHAT_MODEL.test(id) && !EXCLUDE.test(id))
    .sort()
    .map((id) => ({ id, label: id }))
}

async function listAnthropicModels(apiKey: string): Promise<ModelOption[]> {
  const res = await fetch("https://api.anthropic.com/v1/models", {
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
  })
  if (!res.ok) throw await readError(res)
  const data = await res.json()
  return (data.data as Array<{ id: string; display_name?: string }>).map((m) => ({
    id: m.id,
    label: m.display_name ?? m.id,
  }))
}

async function listGoogleModels(apiKey: string): Promise<ModelOption[]> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
  )
  if (!res.ok) throw await readError(res)
  const data = await res.json()
  return (
    data.models as Array<{
      name: string
      displayName?: string
      supportedGenerationMethods?: string[]
    }>
  )
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    // These support generateContent but are single-shot, non-chat variants
    // (TTS, image generation, live-audio, embeddings, Q&A-only, …) — they
    // reject systemInstruction and multi-turn contents entirely, which is
    // exactly the "Developer instruction/Multiturn chat is not enabled for
    // this model" errors.
    .filter(
      (m) => !/tts|image-generation|-live-|live-|aqa|embedding|learnlm|gemma/i.test(m.name)
    )
    .map((m) => ({
      id: m.name.replace(/^models\//, ""),
      label: m.displayName ?? m.name,
    }))
    .sort((a, b) => parseGeminiVersion(b.id) - parseGeminiVersion(a.id))
}

// The list endpoint still returns models that generateContent then rejects
// for newer accounts (that's exactly the "no longer available to new users"
// error) — so put the newest version number first rather than trusting
// whatever order the API happens to return, since that order is what
// auto-selects the default.
function parseGeminiVersion(id: string): number {
  const match = id.match(/gemini-(\d+(?:\.\d+)?)/)
  return match ? parseFloat(match[1]) : 0
}

export function listModels(provider: ProviderId, apiKey: string): Promise<ModelOption[]> {
  switch (provider) {
    case "openai":
      return listOpenAIModels(apiKey)
    case "anthropic":
      return listAnthropicModels(apiKey)
    case "google":
      return listGoogleModels(apiKey)
  }
}

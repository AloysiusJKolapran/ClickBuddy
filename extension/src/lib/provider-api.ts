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
  /** Lets the caller abandon this request (a timeout, or the user pressing Stop). */
  signal: AbortSignal
  /** Called for every chunk received, even ones carrying no visible text. */
  onActivity: () => void
  onText: (text: string) => void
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
  /overloaded?|high demand|capacity|unavailable|rate.?limit|try again|not enabled for this model|not supported (for|with|in) (this|the)|not a chat model|does not support|no longer available|empty response|no response returned|safety filters/i

// Bounds a runaway reply's cost. Deliberately roomy: newer models "think"
// before answering and those hidden tokens count against the same limit, so a
// tight cap comes back as an empty or cut-off answer. (Older models reject
// limits above 4096.)
function maxOutputTokens(model: string): number {
  return /^(gpt-3|gpt-4|chatgpt-4|claude-3-)/i.test(model) ? 4096 : 8192
}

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

/** Yields the JSON payload of each server-sent event, reporting every chunk as activity. */
async function* readEvents(res: Response, onActivity: () => void) {
  if (!res.body) throw new ProviderApiError("Model returned an empty response", 200)
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ""
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    onActivity()
    buffer += value
    const lines = buffer.split("\n")
    buffer = lines.pop() ?? ""
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : ""
      if (data && data !== "[DONE]") yield JSON.parse(data)
    }
  }
  const rest = buffer.startsWith("data:") ? buffer.slice(5).trim() : ""
  if (rest && rest !== "[DONE]") yield JSON.parse(rest)
}

/** What one provider event means, in provider-neutral terms. */
interface ParsedEvent {
  text?: string
  finishReason?: string
  /** Set when the provider refused outright (e.g. safety filters). */
  blocked?: string
}

interface ProviderRequest {
  url: string
  headers: Record<string, string>
  body: unknown
  // oxlint-disable-next-line typescript/no-explicit-any -- untyped provider JSON
  parse: (event: any) => ParsedEvent
  /** The finish reason that means "hit the output limit". */
  lengthReason: string
}

function openAIRequest(params: GenerateParams): ProviderRequest {
  const { image } = params
  return {
    url: "https://api.openai.com/v1/chat/completions",
    headers: { Authorization: `Bearer ${params.apiKey}` },
    body: {
      model: params.model,
      stream: true,
      // Not `max_tokens`: that's deprecated, and reasoning models reject it.
      max_completion_tokens: maxOutputTokens(params.model),
      messages: [
        { role: "system", content: params.systemPrompt },
        ...params.history,
        {
          role: "user",
          content: image
            ? [
                { type: "text", text: params.userPrompt },
                {
                  type: "image_url",
                  image_url: { url: `data:${image.mimeType};base64,${image.base64}` },
                },
              ]
            : params.userPrompt,
        },
      ],
    },
    parse: (event) => ({
      text: event.choices?.[0]?.delta?.content,
      finishReason: event.choices?.[0]?.finish_reason,
    }),
    lengthReason: "length",
  }
}

function anthropicRequest(params: GenerateParams): ProviderRequest {
  const { image } = params
  return {
    url: "https://api.anthropic.com/v1/messages",
    headers: {
      "x-api-key": params.apiKey,
      "anthropic-version": "2023-06-01",
      // Required for calling the Messages API directly from a browser context.
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: {
      model: params.model,
      stream: true,
      max_tokens: maxOutputTokens(params.model),
      system: params.systemPrompt,
      messages: [
        ...params.history,
        {
          role: "user",
          content: image
            ? [
                {
                  type: "image",
                  source: { type: "base64", media_type: image.mimeType, data: image.base64 },
                },
                { type: "text", text: params.userPrompt },
              ]
            : params.userPrompt,
        },
      ],
    },
    parse: (event) => ({
      text: event.delta?.type === "text_delta" ? event.delta.text : undefined,
      finishReason: event.delta?.stop_reason,
    }),
    lengthReason: "max_tokens",
  }
}

function googleRequest(params: GenerateParams): ProviderRequest {
  // Which Gemini models reject `systemInstruction` and/or multi-turn
  // `contents` has changed more than once and isn't predictable from the
  // model list. Folding the system prompt, prior turns, and new message into
  // one user turn is the one shape every text model accepts.
  const transcript = params.history
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n\n")
  const text = [
    params.systemPrompt,
    transcript && `Conversation so far:\n\n${transcript}`,
    `User: ${params.userPrompt}`,
  ]
    .filter(Boolean)
    .join("\n\n")
  const { image } = params

  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${params.model}:streamGenerateContent?alt=sse`,
    headers: { "x-goog-api-key": params.apiKey },
    // No maxOutputTokens on purpose: thinking counts against it, and a cap
    // has caused empty replies here before.
    body: {
      contents: [
        {
          role: "user",
          parts: [
            { text },
            ...(image ? [{ inline_data: { mime_type: image.mimeType, data: image.base64 } }] : []),
          ],
        },
      ],
    },
    parse: (event) => ({
      text: event.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string; thought?: boolean }) => (part.thought ? "" : (part.text ?? "")))
        .join(""),
      finishReason: event.candidates?.[0]?.finishReason,
      blocked: event.promptFeedback?.blockReason,
    }),
    lengthReason: "MAX_TOKENS",
  }
}

const REQUEST_BUILDERS: Record<ProviderId, (params: GenerateParams) => ProviderRequest> = {
  openai: openAIRequest,
  anthropic: anthropicRequest,
  google: googleRequest,
}

/** Streams a reply through `params.onText`; resolves once it's complete. */
export async function streamWithProvider(params: GenerateParams): Promise<{ truncated: boolean }> {
  const request = REQUEST_BUILDERS[params.provider](params)
  const res = await fetch(request.url, {
    method: "POST",
    signal: params.signal,
    headers: { "Content-Type": "application/json", ...request.headers },
    body: JSON.stringify(request.body),
  })
  if (!res.ok) throw await readError(res)
  // Accepted: from here on a quiet model is thinking, not stuck.
  params.onActivity()

  let hasText = false
  let finishReason: string | undefined
  for await (const event of readEvents(res, params.onActivity)) {
    // Providers can fail partway through a 200 response.
    if (event.error) {
      const { message, type, code } = event.error
      throw new ProviderApiError(message || type || "Request failed", Number(code) || 503)
    }
    const { text, finishReason: reason, blocked } = request.parse(event)
    if (blocked) throw new ProviderApiError(`Blocked by safety filters (${blocked})`, 200)
    if (reason) finishReason = reason
    if (text) {
      hasText = true
      params.onText(text)
    }
  }
  if (!hasText) {
    throw new ProviderApiError(
      finishReason ? `No response returned (${finishReason})` : "Model returned an empty response",
      200
    )
  }
  return { truncated: finishReason === request.lengthReason }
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
  const EXCLUDE = /embedding|whisper|tts|dall-e|moderation|audio|realtime|transcribe|image|instruct/i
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
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
    headers: { "x-goog-api-key": apiKey },
  })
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

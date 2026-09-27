import { PROVIDERS, type ApiChatMessage, type ProviderId } from "@/lib/types"

export interface GenerateParams {
  provider: ProviderId
  apiKey: string
  systemPrompt: string
  /** Prior turns, oldest first — excludes the new user message. */
  history: ApiChatMessage[]
  userPrompt: string
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const data = await res.json()
    return data?.error?.message || data?.error || `Request failed (${res.status})`
  } catch {
    return `Request failed (${res.status} ${res.statusText})`
  }
}

async function generateOpenAI(params: GenerateParams): Promise<string> {
  const model = PROVIDERS.find((p) => p.id === "openai")!.apiModel
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: params.systemPrompt },
        ...params.history.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: params.userPrompt },
      ],
    }),
  })
  if (!res.ok) throw new Error(await readErrorMessage(res))
  const data = await res.json()
  return data.choices?.[0]?.message?.content ?? ""
}

async function generateAnthropic(params: GenerateParams): Promise<string> {
  const model = PROVIDERS.find((p) => p.id === "anthropic")!.apiModel
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": params.apiKey,
      "anthropic-version": "2023-06-01",
      // Required for calling the Messages API directly from a browser context.
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      system: params.systemPrompt,
      messages: [
        ...params.history.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: params.userPrompt },
      ],
    }),
  })
  if (!res.ok) throw new Error(await readErrorMessage(res))
  const data = await res.json()
  return data.content?.map((block: { text?: string }) => block.text ?? "").join("") ?? ""
}

async function generateGoogle(params: GenerateParams): Promise<string> {
  const model = PROVIDERS.find((p) => p.id === "google")!.apiModel
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${params.apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: params.systemPrompt }] },
        contents: [
          ...params.history.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }],
          })),
          { role: "user", parts: [{ text: params.userPrompt }] },
        ],
      }),
    }
  )
  if (!res.ok) throw new Error(await readErrorMessage(res))
  const data = await res.json()
  return (
    data.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? "")
      .join("") ?? ""
  )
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

import { getEffectiveModel, getProviderConfig } from "@/lib/settings"
import { generateWithProvider } from "@/lib/provider-api"
import type {
  GenerateMessage,
  GenerateResponse,
  OpenOptionsMessage,
} from "@/lib/messaging"

type IncomingMessage = GenerateMessage | OpenOptionsMessage

// Provider API calls happen here (not in the content script) so the raw key
// only ever exists in extension storage + this worker's memory, never in a
// page's execution context.
chrome.runtime.onMessage.addListener((message: IncomingMessage, _sender, sendResponse) => {
  if (message?.type === "open-options") {
    chrome.runtime.openOptionsPage()
    return undefined
  }

  if (message?.type !== "generate") return undefined

  getProviderConfig(message.provider)
    .then(async (config) => {
      if (!config?.apiKey) {
        const response: GenerateResponse = {
          ok: false,
          error: "No API key saved for this provider yet.",
        }
        sendResponse(response)
        return
      }
      const model = await getEffectiveModel(message.provider)
      const text = await generateWithProvider({
        provider: message.provider,
        apiKey: config.apiKey,
        model,
        systemPrompt: message.systemPrompt,
        history: message.history,
        userPrompt: message.userPrompt,
      })
      const response: GenerateResponse = { ok: true, text }
      sendResponse(response)
    })
    .catch((error: unknown) => {
      const response: GenerateResponse = {
        ok: false,
        error: error instanceof Error ? error.message : "Request failed",
      }
      sendResponse(response)
    })

  return true // keep the message channel open for the async sendResponse above
})

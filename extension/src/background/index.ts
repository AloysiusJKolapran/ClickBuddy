import { getModelChain, getProviderConfig, promoteEffectiveModel } from "@/lib/settings"
import { generateWithProvider, isRetryableOnAnotherModel } from "@/lib/provider-api"
import { sendOpenAsk } from "@/lib/messaging"
import type {
  GenerateMessage,
  GenerateResponse,
  GetTabIdMessage,
  OpenHomeMessage,
  OpenOptionsMessage,
} from "@/lib/messaging"

type IncomingMessage = GenerateMessage | OpenOptionsMessage | GetTabIdMessage | OpenHomeMessage

// The keyboard shortcut set in the manifest (rebindable at
// chrome://extensions/shortcuts) — same "open ClickBuddy" the popup button
// triggers, just from the keyboard. Commands fire with the same "was a
// direct user action" standing as a toolbar-icon click, so activeTab covers
// messaging the tab that was focused when the shortcut was pressed.
chrome.commands.onCommand.addListener((command) => {
  if (command === "open-chat") sendOpenAsk()
})

// Generous on purpose: each attempt is cheap, and giving up early on a long
// model list (some of which may still turn out not to support system
// prompts/multi-turn, despite the exclude-filters in provider-api.ts) just
// means a hard-to-explain error the user has to work around manually.
const MAX_FALLBACK_ATTEMPTS = 10

// Provider API calls happen here (not in the content script) so the raw key
// only ever exists in extension storage + this worker's memory, never in a
// page's execution context.
chrome.runtime.onMessage.addListener((message: IncomingMessage, sender, sendResponse) => {
  if (message?.type === "open-options") {
    // A direct tab-create to our own page's URL needs no special permission
    // and can't fail on a manifest options_page/options_ui quirk the way
    // chrome.runtime.openOptionsPage() can.
    chrome.tabs.create({ url: chrome.runtime.getURL("options.html") })
    return undefined
  }

  if (message?.type === "open-home") {
    const query = message.chatId ? `?open=${encodeURIComponent(message.chatId)}` : ""
    chrome.tabs.create({ url: chrome.runtime.getURL(`chat.html${query}`) })
    return undefined
  }

  if (message?.type === "get-tab-id") {
    // A content script can't ask chrome.tabs for its own id — but the
    // message sender info here already has it for free.
    sendResponse({ tabId: sender.tab?.id })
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

      const chain = (await getModelChain(message.provider)).slice(0, MAX_FALLBACK_ATTEMPTS)
      const startModel = chain[0]
      let lastError: unknown
      let attempts = 0

      for (const model of chain) {
        attempts += 1
        try {
          const text = await generateWithProvider({
            provider: message.provider,
            apiKey: config.apiKey,
            model,
            systemPrompt: message.systemPrompt,
            history: message.history,
            userPrompt: message.userPrompt,
            image: message.image,
          })
          const fellBackFrom = model !== startModel ? startModel : undefined
          if (fellBackFrom) {
            // So the NEXT message (a follow-up included) goes straight to
            // the model that actually works instead of re-failing on the
            // broken one every single turn.
            void promoteEffectiveModel(message.provider, model)
          }
          const response: GenerateResponse = { ok: true, text, modelUsed: model, fellBackFrom }
          sendResponse(response)
          return
        } catch (error) {
          lastError = error
          // Only keep trying other models for busy/overloaded or
          // this-model-can't-do-that errors — a bad key or malformed
          // request would fail identically on every model.
          if (!isRetryableOnAnotherModel(error)) break
        }
      }

      const lastMessage = lastError instanceof Error ? lastError.message : "Request failed"
      const response: GenerateResponse = {
        ok: false,
        error:
          attempts > 1
            ? `Tried ${attempts} models for this provider and all failed — try re-saving your API key in Settings to refresh the model list. Last error: ${lastMessage}`
            : lastMessage,
      }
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

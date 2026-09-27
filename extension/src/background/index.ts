import { PROVIDER_AUTH, type CheckProviderAuthMessage, type CheckProviderAuthResponse } from "@/lib/auth"

// Content scripts can't read other origins' cookies directly; the service
// worker has the "cookies" permission + host_permissions for the provider
// domains, so it does the lookup and replies over runtime messaging.
chrome.runtime.onMessage.addListener((message: CheckProviderAuthMessage, _sender, sendResponse) => {
  if (message?.type !== "check-provider-auth") return undefined

  const check = PROVIDER_AUTH[message.provider]
  if (!check) {
    sendResponse({ signedIn: false } satisfies CheckProviderAuthResponse)
    return undefined
  }

  chrome.cookies.get({ url: check.url, name: check.cookieName }, (cookie) => {
    sendResponse({ signedIn: Boolean(cookie?.value) } satisfies CheckProviderAuthResponse)
  })

  return true // keep the message channel open for the async sendResponse above
})

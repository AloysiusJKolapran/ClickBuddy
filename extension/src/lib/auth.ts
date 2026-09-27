import type { ProviderId } from "@/lib/types"

export interface ProviderAuthCheck {
  /** URL used to resolve which cookies would be sent for this provider. */
  url: string
  /** Name of a cookie that's only present on an authenticated session. */
  cookieName: string
  /** Where "Sign in" sends the user. */
  loginUrl: string
}

/**
 * Best-effort session detection via each provider's own login cookie. These
 * cookie names are undocumented, provider-owned implementation details and
 * can change without notice — when a check can't confirm a session, we fail
 * safe (treat as signed out) rather than guessing the user is logged in.
 */
export const PROVIDER_AUTH: Record<ProviderId, ProviderAuthCheck> = {
  openai: {
    url: "https://chatgpt.com",
    cookieName: "__Secure-next-auth.session-token",
    loginUrl: "https://chatgpt.com/auth/login",
  },
  anthropic: {
    url: "https://claude.ai",
    cookieName: "sessionKey",
    loginUrl: "https://claude.ai/login",
  },
  google: {
    url: "https://gemini.google.com",
    cookieName: "__Secure-1PSID",
    loginUrl: "https://gemini.google.com/app",
  },
}

export interface CheckProviderAuthMessage {
  type: "check-provider-auth"
  provider: ProviderId
}

export interface CheckProviderAuthResponse {
  signedIn: boolean
}

/** Content-script side: ask the background service worker (which has cookie access) to check a provider's session. */
export function checkProviderAuth(provider: ProviderId): Promise<boolean> {
  return new Promise((resolve) => {
    const message: CheckProviderAuthMessage = { type: "check-provider-auth", provider }
    chrome.runtime.sendMessage(message, (response: CheckProviderAuthResponse | undefined) => {
      if (chrome.runtime.lastError) {
        resolve(false)
        return
      }
      resolve(Boolean(response?.signedIn))
    })
  })
}

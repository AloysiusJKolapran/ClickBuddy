// Limits where the app can connect. ClickBuddy itself may only reach Google's
// Gemini address; the window can't reach anything, so even a web address
// hidden in a reply can't send text out. (Claude Code is a separate program
// and makes its own connection to Anthropic.)
import { app, type Session, type WebContents } from "electron"

const ALLOWED_ORIGIN = "https://generativelanguage.googleapis.com"

/** Must run before the app is ready. */
export function restrictApp() {
  const realFetch = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    if (new URL(url).origin !== ALLOWED_ORIGIN) throw new Error("ClickBuddy blocked a connection")
    return realFetch(input, { ...init, redirect: "error" })
  }

  // The window's browser engine: no host name resolves, and its own
  // background requests (component updates, reporting) are off.
  app.commandLine.appendSwitch("host-resolver-rules", "MAP * ~NOTFOUND")
  app.commandLine.appendSwitch("disable-background-networking")
  app.commandLine.appendSwitch("disable-component-update")
  app.commandLine.appendSwitch("disable-domain-reliability")
  app.commandLine.appendSwitch("no-pings")
  app.commandLine.appendSwitch("force-webrtc-ip-handling-policy", "disable_non_proxied_udp")
}

export function restrictSession(session: Session, scheme: string) {
  session.webRequest.onBeforeRequest(({ url }, callback) => {
    callback({ cancel: !url.startsWith(`${scheme}:`) && !url.startsWith("data:") })
  })
  session.enableNetworkEmulation({ offline: true })
  // Electron would otherwise download dictionaries from Google.
  session.setSpellCheckerEnabled(false)
  session.on("will-download", (event) => event.preventDefault())
  const isAllowed = (permission: string) => permission === "clipboard-sanitized-write"
  session.setPermissionRequestHandler((_contents, permission, callback) =>
    callback(isAllowed(permission))
  )
  session.setPermissionCheckHandler((_contents, permission) => isAllowed(permission))
}

export function restrictContents(contents: WebContents) {
  contents.setWindowOpenHandler(() => ({ action: "deny" }))
  contents.on("will-navigate", (event) => event.preventDefault())
  contents.on("will-attach-webview", (event) => event.preventDefault())
}

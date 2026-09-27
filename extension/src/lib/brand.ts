// `public/*` assets are served as-is from the extension's own origin, but a
// plain "/public/..." path only resolves correctly in an extension page
// (popup/options) — inside a content script's Shadow DOM, that same path
// would resolve against the *host page's* origin instead. getURL() gives an
// absolute chrome-extension://… URL that works correctly in every context.
export const BRAND_ICON_URL = chrome.runtime.getURL("public/icons/icon-128.png")

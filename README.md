# ClickBuddy

ClickBuddy is a Chrome extension that turns any webpage into an AI workspace. Highlight text to summarize it, explain it, fix it, or draft a reply to it — using your own ChatGPT, Claude, or Gemini API key. No account, no subscription, no data leaving your browser except straight to the AI provider you pick.

There's also a [Windows desktop app](desktop/README.md) that works on text copied from any program.

## Features

**Select text, get help instantly**
- Highlight any text on a page and a small mascot icon appears near your cursor. Click it for a menu of quick actions. This works in ordinary text, text boxes, rich editors, iframes, and pop-up dialogs — but never in password fields.
- Built-in actions: **Summarize**, **Explain**, **Improve writing**, **Fix grammar & spelling**, **Write an email**, **Suggest reply** (drafts a reply to an email/ticket thread using the whole thread for context), **Add to Notes**, and **Ask a question** (a free-form composer).
- Rewrite-style replies (Improve writing, Fix grammar, Write an email, Suggest reply) get an **Insert** button right in the chat — click it to replace your original selection with the AI's text, when that text is editable (Ctrl+Z undoes it). Every reply also has a **Copy** button. Works great for polishing a draft directly inside Gmail, Outlook, or any other editable field.

**Open it from any app**
- `Ctrl+Shift+9` / `Cmd+Shift+9` opens ClickBuddy in its own small window from anywhere on your computer, as long as Chrome is running. Copy text in Word, Slack, or any other app, press the shortcut, and click **Use copied text**.
- ClickBuddy can't see what's selected inside other desktop apps — Chrome extensions aren't allowed to — which is why the text has to be copied first.
- The same window opens on pages where Chrome doesn't run extensions (`chrome://` pages, the Web Store).
- Right-clicking a selection and choosing **Ask ClickBuddy about this** works too.

**A floating chat, wherever you need it**
- Replies appear as they're written, and you can stop one partway.
- Select something else while a chat is open to continue with it in the same conversation.
- Opens as a draggable, resizable window right on the page — never a separate tab unless you want one.
- Minimizes to a small pill you can drag out of the way without losing the conversation.
- Each tab keeps its own conversation, and reopening ClickBuddy on a page you've already chatted on picks up right where you left off.
- Attach a screenshot or image (paste it or use the file picker), or pull in the entire page's readable content (via the same Reader View–style extraction Firefox uses) to ask about the whole article, not just a snippet.

**ClickBuddy Home**
- Click the ClickBuddy icon in the floating widget to open a full-tab view — a proper chat interface with a collapsible sidebar of your past conversations, similar to Claude's or Gemini's own apps.
- Greets you with a rotating, time-aware message instead of a blank screen.

**Bring your own key (BYOK)**
- Connect ChatGPT, Claude, and/or Gemini with your own API key — ClickBuddy calls each provider's official API directly from your browser.
- Keys are stored only in ClickBuddy's own storage in your browser, which websites can't read, and are never sent anywhere except the provider you're using.
- Automatically fetches your account's real available models and falls back to another model in your chain if one is overloaded or temporarily unavailable.

**Make it yours**
- Light, dark, or system theme — applied consistently across the popup, options page, Home page, and the floating widget.
- Pick which corner of the screen the floating widget first appears in.
- Configure the quick-actions menu: reorder the four slots, swap in a hidden built-in prompt, or write and add your own custom prompt with its own instruction.
- `Ctrl+Shift+K` / `Cmd+Shift+K` opens ClickBuddy on the current page, using whatever's selected. Both shortcuts can be changed at `chrome://extensions/shortcuts`.

## Installing it

ClickBuddy isn't on the Chrome Web Store yet — you run it from source, which takes about five minutes.

### 1. Get the code and build it

You'll need [Node.js](https://nodejs.org/) 18 or later installed.

```bash
git clone https://github.com/AloysiusJKolapran/ClickBuddy.git
cd ClickBuddy/extension
npm install
npm run build
```

This produces a `dist/` folder — that's the actual unpacked extension.

### 2. Load it into Chrome (or Edge, or Brave)

1. Go to `chrome://extensions` (or your browser's equivalent).
2. Turn on **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the `extension/dist` folder you just built.
4. ClickBuddy's icon should now appear in your toolbar — pin it for easy access.

### 3. Connect an AI provider

1. Click the ClickBuddy toolbar icon, then **Connect ChatGPT / Claude / Gemini**.
2. Paste in an API key from whichever provider(s) you use:
   - OpenAI: <https://platform.openai.com/api-keys>
   - Anthropic (Claude): <https://console.anthropic.com/settings/keys>
   - Google (Gemini): <https://aistudio.google.com/app/apikey>
3. That's it — highlight some text on any page and try it out.

### Updating

Pull the latest code, run `npm run build` again, then click the refresh icon on ClickBuddy's card at `chrome://extensions`. If the `Ctrl+Shift+9` shortcut doesn't respond after updating, check that it's set at `chrome://extensions/shortcuts`.

### Developing

```bash
npm run dev     # Vite + CRXJS dev server with hot reload
npm run build   # production build into dist/
npm run lint    # oxlint
```

## Website

The website is plain HTML, CSS and JavaScript in `docs/`, ready for GitHub Pages. Its download buttons point to `ClickBuddy-Setup.exe` and `ClickBuddy-Chrome.zip` on this repo's latest release, so each release needs both files under those names.

## Privacy & permissions

ClickBuddy only requests what it needs to work:

- **storage** — to save your API keys, preferences, and conversation history locally.
- **unlimitedStorage** — so the browser doesn't clear your saved API keys if the disk fills up.
- **activeTab** / **tabs** — so the popup's recent-chats list can find and switch to a tab you already chatted on.
- **scripting** — to open ClickBuddy in a tab that was already open before you installed or updated it, only when you ask for it there.
- **contextMenus** — for the right-click menu entry.
- Network access is restricted to exactly three hosts: the OpenAI, Anthropic, and Google Gemini APIs — nothing else. Requests go straight from your browser to whichever provider you're using, with your own key.

The extension has no backend of its own and no analytics.

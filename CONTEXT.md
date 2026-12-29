# ClickBuddy: project context

Everything needed to continue ClickBuddy, or rebuild it from scratch: what it is, what was decided and why, and how each part behaves. Code comments cover the finer detail. Where this file and the code disagree, the code is right and this file needs fixing.

This repository is public. Never put API keys, email addresses or other private details here.

**Last updated:** 29 December 2026 (extension 0.2.1, Windows app 0.1.0, release `v0.2.1`)

## 1. What ClickBuddy is

An AI helper that works on text you already have in front of you. Select or copy text, pick an action such as Summarize or Improve writing, and read the answer beside it. Users bring their own AI key.

| Part | Folder | What it does |
|---|---|---|
| Browser extension | `extension/` | Works on selected text in Chrome, Edge and Brave. ChatGPT, Claude or Gemini. |
| Windows app | `desktop/` | Works on text copied from any program. Gemini, or Claude Code when run from source. |
| Website | `docs/` | Explains ClickBuddy, plays demos, links to the downloads. |
| Store files | `store/` | Chrome Web Store text and images. Prepared, not submitted. |

**Links**

- Repository: https://github.com/AloysiusJKolapran/ClickBuddy
- Website: https://aloysiusjkolapran.github.io/ClickBuddy/
- Privacy policy: https://aloysiusjkolapran.github.io/ClickBuddy/privacy.html

## 2. Rules that must not be broken

1. **Nothing reaches ClickBuddy's makers.** No server, account, analytics or error reporting. Text goes from the user's computer to the AI provider they chose, and nowhere else.
2. **Nothing is sent until the user acts:** picking an action, sending a message, or saving a key. The one exception is that opening the extension's key settings with a key saved contacts that provider to refresh its model list.
3. **Password fields are never read.** The Windows app also skips text that a password manager marks as secret.
4. **API keys stay out of web pages.** In the extension they sit in its own database, which only the background worker and the key settings page open. Scripts on web pages can't. In the Windows app the window never receives the saved key.
5. **AI replies are untrusted.** They are sanitized before display, and never run.
6. **The installed Windows app never offers Claude Code.** Anthropic's terms say apps built for other people should use API keys, not Claude sign-ins.
7. **Never overwrite text the user didn't select.** Insert checks that the original text is still there first.

If a change affects what is sent, saved or contacted, update `docs/privacy.html`, `store/listing.md` and both READMEs too.

## 3. Decisions

Newest last. "User" means the project owner asked for or chose it. The rest were engineering choices.

### Product and AI providers

| Decision | Why |
|---|---|
| Users bring their own API key | Driving the ChatGPT, Claude or Gemini websites through the user's sign-in would mean copying private interfaces. It is fragile and probably against their terms. |
| Chats don't appear in the providers' own apps | Their APIs and web apps are separate systems. "Open in Claude" copies the conversation so it can be pasted there. |
| Fetch each account's live model list | Fixed model names stop working when models are renamed or retired. |
| Fall back to the next model on overload, timeout or an unsupported request, then remember the one that worked | Otherwise every message fails on the same broken model. |
| Gemini gets one flat block of text, with no system field or multi-turn list | Support for those varies by model and kept causing errors. Every text model accepts this shape. |
| Gemini has no output limit; others get 8192 tokens, or 4096 for older models | Hidden "thinking" counts against the limit and caused empty replies. An earlier limit of 1024 was too tight. |
| An empty reply is an error | It used to show as a blank bubble. |
| Images and page text are sent once, never repeated in later turns | Repeating them makes every later message cost more. |
| Prompts are short and say "no preamble" | They are resent with every message. |

### Extension

| Decision | Why |
|---|---|
| A tiny script on each page; the full interface loads on first use | **User** reported lag. The script runs in every frame of every page. |
| Replies stream in, with Stop and Try again | Waiting for the whole answer felt slow. |
| Selection works in text boxes, iframes, web components and dialogs | **User** reported it failing on some screens. |
| The interface sits in a shadow root and the browser's top layer | Keeps site styles out, and stays above dialogs and full-screen content. |
| The button appears about 2 cm from the cursor | **User** request: near the pointer without covering the text. |
| Three configurable actions plus a fixed "Ask a question" | A short menu, and there is always a way to type freely. |
| Close files the chat under Home; Minimize keeps it open | Closing means "start fresh here", not "delete". |
| Chats are stored separately, by tab and page | One shared entry was slow, and two tabs on the same page overwrote each other. |
| Keys sit in the extension's own database (IndexedDB), not `chrome.storage` | **User** approved the fix on 27 December 2026. Scripts on web pages can read `storage.local` and are sent every change to it. It replaced keeping keys in `storage.local`. They were never in `storage.sync`, so they don't travel through the Google account. |
| `Ctrl+Shift+9` opens a small window from any app | **User** wanted it "openable across the system". Chrome only suggests Ctrl+Shift+0–9 for global shortcuts and can't see selections in other apps. |

### Windows app

| Decision | Why |
|---|---|
| A separate desktop app where everything stays local | **User** request, to give people a sense of security. |
| Uses the Gemini API key or an AI tool already on the PC (Claude Code), not a model run on the PC | **User** choice. |
| Works on copied text | Reading other programs' selections isn't reliable. Copying works everywhere. |
| Copied text is shown first and sent only after a click | Follows rule 2. |
| Electron, sharing the extension's chat components | One chat interface to maintain. |
| Network limits are built into the app | Makes the privacy promise something the code enforces. |
| Key and chats are encrypted for the Windows account, in one folder | Deleting `.clickbuddy` removes everything. |
| Installer, not an APK | **User** asked for an "apk", but that is Android's format. There is no phone app. |

### Website and publishing

| Decision | Why |
|---|---|
| Hosted on GitHub Pages under `AloysiusJKolapran` | **User** choice. |
| Animated Jira, email and chat demos | **User** request, so visitors can see how it works. |
| Layout is symmetrical and evenly balanced | **User** request. |
| The website doesn't mention that Google may use free-tier text | **User** request. It stays on the Windows app's key screen, in `desktop/README.md`, and in general terms in the privacy policy. |
| Privacy questions go to GitHub issues | No personal email is published. |
| **Not on the Chrome Web Store for now.** People download the extension and the Windows app from the website | **User** decision on 27 December 2026, to avoid the registration fee. The `store/` files are kept in case this changes. |
| This context file is kept up to date with every decision | **User** request on 27 December 2026. |

## 4. Extension

**Built with:** Manifest V3, TypeScript 6, React 19, Vite 8, `@crxjs/vite-plugin` 3, Tailwind 4, shadcn/ui (`base-nova` style on Base UI, neutral colours), lucide icons, `marked`, `dompurify`, `@mozilla/readability`, Geist font. `@/` means `extension/src/`.

### Files

| Path | Role |
|---|---|
| `src/manifest.ts` | Permissions, shortcuts, icons, version |
| `src/background/index.ts` | Shortcuts, right-click menu, opening ClickBuddy on tabs, message routing |
| `src/background/generate.ts` | Runs a reply: model fallback, timeouts, keep-alive |
| `src/content/index.ts` | The tiny script on every page. Keep heavy imports out. |
| `src/content/selection.ts` | Finds and follows the selection |
| `src/content/host.ts` | Shadow root, top layer, style isolation |
| `src/content/ui.tsx`, `App.tsx` | Mounts the interface; the chat window loads lazily |
| `src/content/components/sidebar.tsx` | The floating chat window |
| `src/content/insert-text.ts` | Puts a reply back into the page |
| `src/components/chat/` | Message list and composer, shared with Home and the Windows app |
| `src/hooks/use-chat.ts` | One conversation: send, stream, stop, retry |
| `src/lib/api-keys.ts` | Saves and reads API keys. Never import it from `src/content`. |
| `src/lib/provider-api.ts` | All provider calls and model lists, shared with the Windows app |
| `src/lib/quick-actions.ts` | Action wording and menu settings |
| `src/lib/page-chats.ts` | Saved chats |
| `src/lib/companion.ts` | The small window opened by `Ctrl+Shift+9` |
| `src/main.tsx` | Toolbar popup (`index.html`) |
| `src/chat/` | ClickBuddy Home and Settings (`chat.html`); `?compact=1` is the small window |
| `src/options/` | API keys and models (`options.html`) |

### Manifest

- **Permissions:** `storage`, `unlimitedStorage` (so saved keys aren't cleared when the disk is full), `activeTab`, `tabs`, `scripting`, `contextMenus`.
- **Hosts:** `api.openai.com`, `api.anthropic.com`, `generativelanguage.googleapis.com`.
- **Content script:** `<all_urls>`, all frames, `match_origin_as_fallback`, at `document_idle`.
- **Shortcuts:** `Ctrl+Shift+K` opens on the page; `Ctrl+Shift+9` is global. On Mac, Command replaces Ctrl.
- `chat.html` must be listed as a Vite build input, because nothing in the manifest refers to it.

### Selecting text

- Listens in the capture phase on `window`, because some sites stop events. Mouse selections are checked just after `mouseup`; keyboard and touch ones 250 ms after the last change.
- Reads text areas and `text`, `search`, `url` and `tel` inputs. Passwords are left out on purpose.
- The button follows the text when it scrolls, and disappears when the text leaves the screen.
- Iframes smaller than 200 × 80 are skipped. A selection in an iframe opens its chat in the main page, and Insert is routed back to that frame.
- After an extension update, the new script tells the old one to clean up. Tabs opened before installation get the script injected when the user asks for ClickBuddy there.
- Where extensions can't run (`chrome://`, the Web Store, some PDFs), the small window opens instead.

### Actions

`ASK` is always last. The default menu is Summarize, Explain, Improve writing. Users can reorder or swap the first three and write their own. Actions marked Insert can replace the selected text.

| Action | Insert | Instruction sent |
|---|---|---|
| Summarize | | Summarize the passage above into 3-5 key takeaways as a short bulleted list. |
| Explain | | Explain the passage above in simple, plain language, as if to someone unfamiliar with the topic. |
| Improve writing | Yes | Rewrite the passage above for clarity, grammar, and tone, keeping its original meaning. Reply with only the rewritten text — no preamble. |
| Fix grammar & spelling | Yes | Fix only the grammar, spelling, and punctuation in the passage above — keep the wording, tone, and meaning otherwise unchanged. Reply with only the corrected text — no preamble. |
| Write an email | Yes | Draft a polished, professional email from the passage above (treat it as rough notes to expand into a full email). Reply with only the email text — no preamble. |
| Suggest reply | Yes | The passage above is an email or ticket/issue thread (oldest message first). Using the whole thread for context, draft an appropriate reply to its most recent message. Reply with only the reply text — no preamble. |
| Add to Notes | | Extract the passage above into a short list of actionable bullet points suitable for saving as notes. |
| Ask a question | | None: opens an empty message box |

System prompt with a passage: *You are ClickBuddy, a browser reading assistant. The user highlighted this passage: """…""" Answer directly and concisely — no preamble.* Without one: *You are ClickBuddy, a browser assistant. Answer directly and concisely — no preamble.*

### Replies

- The page opens a port named `clickbuddy:generate`. The worker sends `ping`, `status`, `delta`, then one `done` or `error`.
- Up to 10 models are tried. Limits are on silence, not length: 10 s for a first response (28 s for the last model), then 30 s between chunks. A ping every 20 s keeps the worker alive.
- Once text is showing, it never switches model, since that would join two different answers. Errors such as a bad key stop at once.
- Streamed text is painted once per frame, and older messages are memoized.

| Provider | Request | Built-in default model |
|---|---|---|
| OpenAI | `POST /v1/chat/completions`, `max_completion_tokens` | `gpt-4o` |
| Anthropic | `POST /v1/messages`, header `anthropic-dangerous-direct-browser-access` | `claude-sonnet-5-6` |
| Google | `POST /v1beta/models/{model}:streamGenerateContent?alt=sse`, key in the `x-goog-api-key` header, never the URL | `gemini-3.8-flash` |

Defaults only apply until a key is saved and the live list is fetched. Non-chat models (speech, image, embedding and similar) are filtered out. Gemini models are sorted newest first, because Google lists retired ones.

### Chat window

- 400 × 540 at first, 360 × 320 minimum, resizable from every edge. Starts in the corner chosen in Settings, bottom right by default. Minimizes to a 48 px button.
- Position is written straight to the element once per frame. Don't put a CSS transition on it, or dragging lags.
- Escape stops a reply, or closes the window if nothing is running.
- Hovering the quoted passage scrolls to it and highlights it, without changing the page.
- "Include this page" uses Readability on a copy of the page, up to 15,000 characters. Images can be up to 5 MB; only a 320 px thumbnail is saved.

### Page isolation

Inside the shadow root, `rem` is converted to `px`, `@property` and `@font-face` are removed (they don't work there), and key and click events are stopped from reaching the page. Without this, Gmail would archive a message when the user types "e".

### Insert

Uses `document.execCommand("insertText")`. It is deprecated, but it is the only method rich editors such as Gmail accept as real typing, and Ctrl+Z still works.

### Storage (`chrome.storage.local`)

| Key | Holds |
|---|---|
| `clickbuddy:providerSettings` | Each connected provider's chosen model and model list, without its key |
| `clickbuddy:providerLastUsed` | Which provider to open with |
| `clickbuddy:quickActions` | Menu and custom actions |
| `clickbuddy:preferences` | Theme, display name, starting corner |
| `clickbuddy:chat:<id>` | One chat each, 60 at most, oldest removed first |

API keys are in the IndexedDB database `clickbuddy`, store `apiKeys`, one per provider id. Keys saved by 0.2.0 or earlier are moved there when the worker starts. If a key goes missing, that provider is marked as not connected, so the chat asks for it again.

Chat ids are `<tabId>::<origin+path>`, `archived:…` or `standalone:…`. `clickbuddy:pageChats` is the old format and is migrated on start. Text for the small window passes through `storage.session`, so it never appears in a web address.

## 5. Windows app

**Built with:** Electron 45, React 19, Vite 8, Tailwind 4, electron-builder 26. It imports components, hooks and `provider-api.ts` from `extension/src`, so both folders need `npm install`. `desktop/vite.config.ts` swaps `@/lib/messaging` for the desktop version.

| Path | Role |
|---|---|
| `electron/main.ts` | Window, tray, shortcut, clipboard, serving the interface |
| `electron/network.ts` | Everything the app may connect to |
| `electron/gemini.ts`, `claude-code.ts` | The two ways to get an answer |
| `electron/encrypted-file.ts`, `settings.ts`, `chats.ts`, `paths.ts` | Encrypted storage |
| `electron/preload.cjs`, `shared.ts` | The only bridge between window and app, and its types |
| `src/` | The window: chat, past chats, settings |

**How it behaves**

- `Ctrl+Shift+Space` opens it near the cursor with the copied text; pressing it again hides it. If the shortcut is taken it tries `Ctrl+Alt+Space`, then `Ctrl+Shift+8`.
- Closing the window hides it. Quit from the icon by the clock. Only one copy runs at a time.
- New copied text starts a new chat, unless a reply is still being written.
- The first screen asks for a Gemini key and checks it with Google before saving.
- Up to 90,000 characters of a passage are sent.
- Text only: no images, page reading, Insert or custom actions.
- Gemini tries `gemini-3.8-flash`, then `gemini-3.5-flash-lite`. These two names are fixed in `electron/gemini.ts` and need updating when Google retires them.

**How privacy is enforced**

- The app's own requests can only reach `https://generativelanguage.googleapis.com`, and redirects are refused.
- The window can't reach the network at all: no address resolves, it is set offline, and its content policy blocks connections. It also can't open pages or download files.
- The window is sandboxed, with context isolation on and Node off. Developer tools are off in the installed app.
- Files are encrypted with Electron `safeStorage` in `%USERPROFILE%\.clickbuddy`. If encryption isn't available, saving fails rather than writing readable text. `CLICKBUDDY_HOME` changes the folder, which helps with testing.

**Claude Code** (from source only) looks for `claude.exe` in `~/.local/bin` and `PATH`. It runs in an empty folder with every tool, MCP server and slash command turned off, safe mode on and no saved session. The text goes in through stdin, because other programs can see command lines. Exact options are in `electron/claude-code.ts`.

## 6. Website

Plain HTML, CSS and JavaScript in `docs/`, with no build step. GitHub Pages serves it from `main`, folder `/docs`.

- **Order of the page:** hero with the Gmail demo, Jira demo, Slack demo (Windows app), eight actions with sample answers, privacy, downloads and setup, questions, footer.
- **Demos:** the HTML is the finished picture. `demo.js` rewinds and plays it, only while it is on screen. Each has a pause button. With reduced motion on, the finished picture stays still.
- **Look:** Geist font stored locally; ink `#11142d`, mint `#d9f4ec`, green `#22c9a5`, white ground; 1200 px maximum width, equal edges, centred headings. No outside scripts, fonts, cookies or analytics.
- **Layout changes** at 1080, 760 and 560 px. Check 1440, 1024, 768, 390 and 320.
- **Copy:** short and plain. People and messages in the demos are made up. The footer says the product names belong to their owners.
- **Download buttons** point to `releases/latest/download/`, so file names must stay the same in every release.

## 7. Brand

The mascot is a smiling cursor with a chat bubble. **The artwork can't be recreated from this file**, so keep `extension/branding/brand-master.png` (1054 px) and `brand-512.png` safe.

- `icon-16`, `32`, `48`, `128`: the full logo, for the toolbar and inside the app.
- `icon-store-128`: the same with 16 px of space around it, as the store asks.
- `mascot-face`: the face alone, for the button beside selected text.

## 8. Build and release

Needs Node.js 22.12 or later; last built with 24.14. Run each block from the repository root.

```powershell
cd extension; npm install; npm run build
```

This makes `extension/dist`. Load it at `chrome://extensions` with Developer mode on, using **Load unpacked**. `npm run lint` checks the code.

**After every build, click Reload on ClickBuddy at `chrome://extensions`, then refresh open tabs.** A build renames the script files. Until Reload, Chrome looks for the old names, so the button beside selected text silently stops appearing. This happened on 27 December 2026, when 0.2.1 was built while Chrome was still running 0.2.0. A test in a separate Chrome confirmed both the cause and the fix.

```powershell
cd desktop; npm install; npm start
```

```powershell
cd desktop; npm run installer
```

This makes `desktop/release/ClickBuddy-Setup.exe`.

**To publish a release**

1. Raise the version of each part that changed, in `extension/src/manifest.ts` or `desktop/package.json`.
2. Build the parts that changed. If the Windows app hasn't changed, reuse the last installer. (0.2.1 has the same one as 0.2.0.)
3. Copy `extension/dist` to a folder named `ClickBuddy-Chrome` and zip that folder as `ClickBuddy-Chrome.zip`. The website's steps rely on the folder name.
4. Create a GitHub release with exactly these two files: `ClickBuddy-Setup.exe` and `ClickBuddy-Chrome.zip`.
5. Download both from the website and try them.

A Web Store zip is different: `manifest.json` must be at the top level, with no outer folder. See `store/listing.md`.

**Git:** the public repository is the `public` remote. Work has been on `desktop-app-and-extension-overhaul`, pushed to `main` there:

```powershell
git push public desktop-app-and-extension-overhaul:main
```

Pushing to `main` updates the live website. The `origin` remote is an older repository and isn't used. `dist`, `build`, `release` and `node_modules` aren't in Git.

## 9. Rebuilding from scratch

If the code is available, clone it and follow section 8. If only this file survives, build in this order:

1. Extension shell: manifest, build setup, background worker and the three pages.
2. `provider-api.ts` and `generate.ts`. Test streaming, fallback and errors for each provider.
3. Key settings and storage.
4. Selection script and isolated host. Test text boxes, iframes, dialogs and Gmail early, because this is the hardest part.
5. Chat window, then Insert, saved chats, Home and the small window.
6. Windows app, reusing the chat components. Put the network limits in first.
7. Website, privacy policy and release.

**Check before calling it done**

- Selection works in normal text, a text box, a rich editor, an iframe and a dialog, and never in a password field.
- Insert replaces the right text, and Ctrl+Z undoes it.
- Stop, Try again and model fallback work.
- Two tabs on the same page keep separate chats.
- After saving a key, a script on a web page finds it neither in `chrome.storage` nor in its change events.
- The only network requests go to the chosen provider.
- The Windows app reaches only Google, and its files aren't readable as text.

## 10. Current state

**Working and checked:** the extension's main actions and API key storage, including moving old keys, in a test Chrome with simulated replies, the packaged Windows app opening, and the website at the widths in section 6.

**Not tested yet**

- Running the Windows installer.
- A real Gemini answer in the Windows app.
- The extension with a real key, or in real Gmail, Jira or Slack.
- Microsoft Edge.

**Known issues**

- Previews in the saved chat lists show raw `**` around bold words.
- The installer isn't signed, so Windows may warn about it.
- Neither part updates itself. People have to download new versions. For the extension, they must replace the files in the same folder and click Reload. Chrome ties a hand-loaded extension's data to its folder, so a new folder starts without their keys and chats.
- There is no automated test suite. Earlier checks used throwaway scripts that aren't in the repository.
- The repository has no licence, so others have no stated right to reuse the code.

**Ideas, not agreed:** publish on Microsoft Edge Add-ons, which has no registration fee; sign the installer; add a licence.

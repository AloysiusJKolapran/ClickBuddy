# Chrome Web Store listing for ClickBuddy

Copy each part into the matching field at https://chrome.google.com/webstore/devconsole. Field names in the dashboard may differ slightly.

## Package

Upload `desktop/release/ClickBuddy-WebStore.zip`. To make it again, run `npm run build` in `extension`, then zip what's inside `extension/dist`, with `manifest.json` at the top level.

The name and short description come from the package:

- **Name:** ClickBuddy — AI Reading & Writing Assistant
- **Short description:** Highlight text anywhere to summarize, explain, or chat with ChatGPT, Claude, or Gemini.

## Store listing tab

**Category:** Productivity (the closest match; the exact name may differ)

**Language:** English

**Detailed description:**

```
Select text on a web page and ClickBuddy helps you with it, right where you are.

You need your own API key from OpenAI, Anthropic or Google. ClickBuddy itself is free and has no account. Your AI provider may charge for what you use. A ChatGPT or Claude subscription doesn't include an API key.

WHAT YOU CAN DO
• Summarize a long ticket, thread or article
• Explain a confusing paragraph in plain words
• Improve your writing, or fix grammar and spelling
• Turn rough notes into an email
• Draft a reply to a message
• Pull out action points
• Ask your own question about the text

HOW IT WORKS
1. Select some text and click the smiling cursor that appears.
2. Pick an action.
3. Read the answer beside the page. If you selected text you can edit, click Insert to replace it with the new version.

ALSO INCLUDED
• Read the whole page and ask about any part of it
• Attach a screenshot or image
• Write your own actions and choose which ones lead the menu
• Return to recent chats
• Keyboard shortcuts, plus light and dark themes

YOUR DATA
ClickBuddy has no server. Text is sent only when you ask for help, straight from your browser to the provider you connected. Your keys and chats are saved in your browser. ClickBuddy ignores password fields.

ClickBuddy is not affiliated with OpenAI, Anthropic or Google. ChatGPT, Claude and Gemini are trademarks of their owners.
```

**Images** (in this folder):

| Field | File |
|---|---|
| Screenshots, in this order | `screenshot-1-menu.png`, `screenshot-2-inserted.png`, `screenshot-3-ticket.png`, `screenshot-4-explain.png`, `screenshot-5-settings.png` |
| Small promo tile | `promo-440x280.png` |

The 128 × 128 icon is inside the package.

**Website:** https://aloysiusjkolapran.github.io/ClickBuddy/

**Support link:** https://github.com/AloysiusJKolapran/ClickBuddy/issues

## Privacy tab

**Single purpose:**

> ClickBuddy helps people understand and write text. The user selects text on a page, picks an action such as Summarize or Improve writing, and sees an answer from the AI provider they connected with their own API key.

**Why each permission is needed:**

| Permission | Reason |
|---|---|
| `storage` | Saves the user's API keys, settings and recent chats in their own browser. |
| `unlimitedStorage` | Stops the browser from clearing the user's saved API keys when the disk fills up. |
| `activeTab` | Opens ClickBuddy on the current tab when the user clicks the toolbar icon, uses the shortcut or picks the right-click menu item. |
| `tabs` | Reopens a saved chat on the page it came from. ClickBuddy compares the chat's address with open tabs and switches to the matching one. Tab addresses are not sent anywhere. |
| `scripting` | Opens ClickBuddy in tabs that were already open when it was installed or updated, only when the user asks for it there. |
| `contextMenus` | Adds "Ask ClickBuddy about this" to the right-click menu for selected text. |
| Host permissions (`api.openai.com`, `api.anthropic.com`, `generativelanguage.googleapis.com`) | Sends the user's request to the provider they connected and receives the answer. |
| Content script on all sites | People select text on any site, such as webmail, ticket tools and articles, so the button has to be available everywhere. The script only watches for a selection. It ignores password fields and sends nothing until the user picks an action. |

**Remote code:** No. All code is inside the package. The provider's replies are shown as text and never run.

**Data usage, suggested answers:** the form asks what the extension handles, even when its maker never receives it. Tick:

- **Authentication information:** the user's API keys.
- **Website content:** selected text, attached images and page text the user chooses to include.
- **Personal communications:** the user may select emails or messages.
- **Web history:** the title and address of pages where the user started a chat are saved on their computer.

Leave the others unticked. Read the three statements below the list, which cover not selling data, not using it for unrelated purposes and not using it for lending. ClickBuddy's code fits all three, but you are the one certifying them.

**Privacy policy:** https://aloysiusjkolapran.github.io/ClickBuddy/privacy.html

## Distribution tab

- **Visibility:** start with Unlisted, so only people with the link can install it. Switch to Public when it has been tried.
- **Regions:** all regions.

## Test instructions for the reviewer

ClickBuddy needs an API key, so a reviewer can't see an answer without one. If the dashboard has a test instructions field, paste this:

```
1. Click the ClickBuddy toolbar icon and connect a provider with an API key.
   A free Gemini key is available at https://aistudio.google.com/app/apikey
2. Open any article and select a paragraph.
3. Click the smiling cursor that appears and choose Summarize.
4. In any text box, type a sentence, select it, choose Improve writing, then click Insert.
```

Don't put your own API key in the listing.

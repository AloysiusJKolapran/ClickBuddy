# ClickBuddy for Windows

Copy text in any app, press **Ctrl+Shift+Space**, and ask your own AI about it. It answers through either:

- **Google Gemini**, with your own API key, or
- **Claude Code**, if it's installed and signed in on this PC. This is only offered when you run ClickBuddy from source; the installer uses Gemini.

## Run it from source

You need [Node.js](https://nodejs.org/) 22.12 or later. The desktop app shares its chat view with the Chrome extension, so both folders need their packages:

```bash
cd extension && npm install
cd ../desktop && npm install
npm start
```

Closing the window keeps ClickBuddy running next to the clock, so the shortcut still works. Right-click its icon to quit.

If another app already uses Ctrl+Shift+Space, ClickBuddy tries Ctrl+Alt+Space, then Ctrl+Shift+8. The start screen shows the one in use.

## Where your text goes

- Copied text is shown to you first. It's sent only when you pick an action or send a message, and only to the AI named at the top of the window.
- ClickBuddy has no server, account, or analytics. Its makers never receive anything.
- **Gemini:** on Google's free tier, Google can use what you send to improve its products, and people may review it. With billing on for the key's Google Cloud project, it doesn't ([terms](https://ai.google.dev/gemini-api/terms)).
- **Claude Code:** text goes to Anthropic under your own Claude account and counts towards its limits. ClickBuddy never sees your sign-in. It runs Claude Code with every tool turned off and tells it not to keep a transcript.
- Your Gemini key and chats are encrypted for your Windows account, in `.clickbuddy` in your user folder. Delete that folder to remove everything.
- Text a password manager marks as secret isn't read.

## How that's enforced

- `electron/network.ts`: the app can only connect to Google's Gemini address, and the window can't connect to anything.
- `electron/claude-code.ts`: the exact options Claude Code runs with.
- `electron/preload.cjs`: everything the window is allowed to ask the app for.

## Build the installer

```bash
npm run installer
```

This makes `release/ClickBuddy-Setup.exe`. It isn't signed, so Windows and company security software may warn about it.

The installer leaves Claude Code out because [Anthropic's terms](https://code.claude.com/docs/en/legal-and-compliance) say apps built for others should use API keys rather than Claude sign-ins.

import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import { MessageCircleQuestion, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { openAskInActiveTab, openOptionsPage } from "@/lib/messaging"

function Popup() {
  return (
    <div className="flex w-72 flex-col gap-3 p-4">
      <div className="flex items-center gap-1.5 font-medium">
        <Sparkles className="size-4 text-primary" />
        ClickBuddy
      </div>
      <p className="text-sm text-muted-foreground">
        Highlight text on any page to summarize, explain, or chat about it — or just
        ask something directly, no selection needed.
      </p>
      <Button
        size="sm"
        onClick={() => {
          openAskInActiveTab()
          window.close()
        }}
      >
        <MessageCircleQuestion className="size-4" />
        Ask ClickBuddy
      </Button>
      <Button size="sm" variant="outline" onClick={openOptionsPage}>
        Connect ChatGPT / Claude / Gemini
      </Button>
      <p className="text-center text-[10px] text-muted-foreground/60">
        v{chrome.runtime.getManifest().version}
      </p>
    </div>
  )
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Popup />
  </StrictMode>
)

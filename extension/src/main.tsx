import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import { Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/badge"

function Popup() {
  return (
    <div className="flex w-72 flex-col gap-2 p-4">
      <div className="flex items-center gap-1.5 font-medium">
        <Sparkles className="size-4 text-primary" />
        ClickBuddy
        <Badge variant="secondary" className="ml-0.5 font-normal">
          demo
        </Badge>
      </div>
      <p className="text-sm text-muted-foreground">
        Highlight text on any page to summarize, explain, or chat about it.
        Settings and account connections are coming soon.
      </p>
    </div>
  )
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Popup />
  </StrictMode>
)

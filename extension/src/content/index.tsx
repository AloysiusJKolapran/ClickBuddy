import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import injectedStyle from "@/index.css?inline"
import { PortalContainerProvider } from "@/lib/portal-container"
import { TooltipProvider } from "@/components/ui/tooltip"
import { App } from "@/content/App"

function mount() {
  const host = document.createElement("div")
  host.id = "clickbuddy-host"
  // The host itself stays out of page flow/layout; every floating element
  // inside positions itself with `fixed` relative to the viewport.
  Object.assign(host.style, {
    position: "fixed",
    top: "0",
    left: "0",
    width: "0",
    height: "0",
    zIndex: "2147483647",
  })
  document.documentElement.appendChild(host)

  const shadowRoot = host.attachShadow({ mode: "open" })

  const style = document.createElement("style")
  style.textContent = injectedStyle
  shadowRoot.appendChild(style)

  const container = document.createElement("div")
  shadowRoot.appendChild(container)

  createRoot(container).render(
    <StrictMode>
      <PortalContainerProvider container={shadowRoot}>
        <TooltipProvider>
          <App shadowRoot={shadowRoot} themeRoot={host} />
        </TooltipProvider>
      </PortalContainerProvider>
    </StrictMode>
  )
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mount)
} else {
  mount()
}

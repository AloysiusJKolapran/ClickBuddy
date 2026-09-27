import * as React from "react"

/**
 * Base UI portals (popover/menu/tooltip) render to `document.body` by default,
 * which would escape our content-script Shadow DOM and lose scoped Tailwind
 * styles. Every shadcn primitive that renders a Portal reads this context and
 * forwards it as the portal's `container`, so popups stay inside our shadow root.
 */
const PortalContainerContext = React.createContext<
  HTMLElement | ShadowRoot | null
>(null)

export function PortalContainerProvider({
  container,
  children,
}: {
  container: HTMLElement | ShadowRoot | null
  children: React.ReactNode
}) {
  return (
    <PortalContainerContext.Provider value={container}>
      {children}
    </PortalContainerContext.Provider>
  )
}

export function usePortalContainer() {
  return React.useContext(PortalContainerContext)
}

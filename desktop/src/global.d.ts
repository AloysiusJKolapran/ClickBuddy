import type { ClickBuddyApi } from "../electron/shared"

declare global {
  interface Window {
    clickbuddy: ClickBuddyApi
  }
}

import type { ProviderInfo, QuickActionId } from "@/lib/types"

// Placeholder response generator so the UX is fully clickable before real
// provider wiring (session-replay auth / BYOK) lands. Every reply says so.
export function mockInitialResponse(
  action: QuickActionId,
  selectionText: string,
  provider: ProviderInfo
): string {
  const preview =
    selectionText.length > 140 ? `${selectionText.slice(0, 140)}…` : selectionText

  const byAction: Record<QuickActionId, string> = {
    summarize: `Summary — demo reply from ${provider.label} (${provider.model})\n\n• Key takeaway one from the selected passage\n• Key takeaway two\n• Key takeaway three\n\n"${preview}"`,
    explain: `Explanation — demo reply from ${provider.label} (${provider.model})\n\nIn simpler terms, this passage is saying: [a plain-language explanation will appear here once connected].\n\n"${preview}"`,
    notes: `Saved to Notes — demo reply from ${provider.label} (${provider.model})\n\n• Actionable point extracted from selection\n• Follow-up item\n\n"${preview}"`,
  }

  return byAction[action]
}

export function mockFollowUpResponse(provider: ProviderInfo): string {
  return `This is a placeholder reply from ${provider.label} (${provider.model}). Connect your account to get real answers here.`
}

import { useMemo } from "react"
import { marked } from "marked"
import DOMPurify from "dompurify"
import { cn } from "@/lib/utils"

marked.setOptions({ breaks: true })

/**
 * Renders model output (which routinely comes back as markdown — bullets,
 * bold, code) as real formatted elements instead of literal "**text**"/"* "
 * showing up in the chat. Sanitized with DOMPurify before being set as HTML
 * — model output is never trusted as-is, since page content (which can
 * itself carry a prompt-injection attempt) feeds into these prompts.
 */
export function Markdown({ content, className }: { content: string; className?: string }) {
  const html = useMemo(() => {
    const raw = marked.parse(content, { async: false }) as string
    return DOMPurify.sanitize(raw)
  }, [content])

  return (
    <div
      className={cn(
        "text-sm break-words",
        "[&>*:first-child]:mt-0 [&>*:last-child]:mb-0",
        "[&_p]:my-1.5",
        "[&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-4",
        "[&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-4",
        "[&_li]:my-0.5",
        "[&_strong]:font-semibold",
        "[&_em]:italic",
        "[&_code]:rounded [&_code]:bg-foreground/10 [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-xs",
        "[&_pre]:my-1.5 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-foreground/10 [&_pre]:p-2 [&_pre]:text-xs",
        "[&_pre_code]:bg-transparent [&_pre_code]:p-0",
        "[&_a]:underline [&_a]:underline-offset-2",
        "[&_h1]:text-base [&_h1]:font-semibold [&_h1]:my-1.5",
        "[&_h2]:text-sm [&_h2]:font-semibold [&_h2]:my-1.5",
        "[&_h3]:text-sm [&_h3]:font-semibold [&_h3]:my-1.5",
        "[&_blockquote]:border-l-2 [&_blockquote]:border-current/20 [&_blockquote]:pl-2 [&_blockquote]:italic",
        className
      )}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

import { useCallback, useRef } from "react"
import type { Size } from "@/hooks/use-draggable"

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

// 360 minimum width — the header carries a model dropdown plus three icon
// buttons (Settings/Expand/Close); narrower than this and they'd get cramped.
const MIN: Size = { width: 360, height: 320 }

// Computed against the live viewport (not a fixed constant) so the sidebar
// can actually be expanded close to fullscreen on a large monitor instead of
// hitting an arbitrary cap.
function getMax(): Size {
  return {
    width: Math.max(MIN.width, window.innerWidth - 40),
    height: Math.max(MIN.height, window.innerHeight - 40),
  }
}

/**
 * Makes an element resizable via a corner handle, writing `width`/`height`
 * straight to its style (batched to one write per animation frame) instead
 * of through React state — see use-draggable.ts for why. Also exposes
 * `setSize` for a programmatic expand/collapse control, applied immediately
 * (no rAF wait) since a button click isn't a continuous drag.
 */
export function useResizable(
  elementRef: React.RefObject<HTMLElement | null>,
  initial: Size
) {
  const size = useRef<Size>(initial)
  const drag = useRef<{
    startX: number
    startY: number
    originWidth: number
    originHeight: number
  } | null>(null)
  const rafId = useRef<number | null>(null)
  const pendingSize = useRef<Size | null>(null)

  const paint = useCallback(() => {
    rafId.current = null
    const next = pendingSize.current
    if (!next) return
    size.current = next
    const el = elementRef.current
    if (el) {
      el.style.width = `${next.width}px`
      el.style.height = `${next.height}px`
    }
  }, [elementRef])

  const apply = useCallback(
    (next: Size) => {
      const max = getMax()
      pendingSize.current = {
        width: clamp(next.width, MIN.width, max.width),
        height: clamp(next.height, MIN.height, max.height),
      }
      if (rafId.current === null) {
        rafId.current = requestAnimationFrame(paint)
      }
    },
    [paint]
  )

  const setSize = useCallback(
    (next: Size) => {
      if (rafId.current !== null) {
        cancelAnimationFrame(rafId.current)
        rafId.current = null
      }
      const max = getMax()
      const clamped = {
        width: clamp(next.width, MIN.width, max.width),
        height: clamp(next.height, MIN.height, max.height),
      }
      size.current = clamped
      pendingSize.current = null
      const el = elementRef.current
      if (el) {
        el.style.width = `${clamped.width}px`
        el.style.height = `${clamped.height}px`
      }
    },
    [elementRef]
  )

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault()
    e.stopPropagation()
    drag.current = {
      startX: e.clientX,
      startY: e.clientY,
      originWidth: size.current.width,
      originHeight: size.current.height,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }, [])

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!drag.current) return
      const { startX, startY, originWidth, originHeight } = drag.current
      apply({
        width: originWidth + (e.clientX - startX),
        height: originHeight + (e.clientY - startY),
      })
    },
    [apply]
  )

  const onPointerUp = useCallback((e: React.PointerEvent<HTMLElement>) => {
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }, [])

  return {
    getSize: () => size.current,
    setSize,
    resizeHandleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      style: { touchAction: "none" as const },
    },
  }
}

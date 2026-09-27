import { useCallback, useRef } from "react"
import type { Size } from "@/hooks/use-draggable"

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

const MIN: Size = { width: 320, height: 320 }
const MAX: Size = { width: 640, height: 800 }

/**
 * Makes an element resizable via a corner handle, writing `width`/`height`
 * straight to its style (batched to one write per animation frame) instead
 * of through React state — see use-draggable.ts for why.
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
      pendingSize.current = {
        width: clamp(next.width, MIN.width, MAX.width),
        height: clamp(next.height, MIN.height, MAX.height),
      }
      if (rafId.current === null) {
        rafId.current = requestAnimationFrame(paint)
      }
    },
    [paint]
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
    resizeHandleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      style: { touchAction: "none" as const },
    },
  }
}

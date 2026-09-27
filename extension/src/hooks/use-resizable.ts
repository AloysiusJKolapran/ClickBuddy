import { useCallback, useRef } from "react"
import type { Size } from "@/hooks/use-draggable"

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

const MIN: Size = { width: 320, height: 320 }
const MAX: Size = { width: 640, height: 800 }

/**
 * Makes an element resizable via a corner handle, writing `width`/`height`
 * straight to its style during drag (see use-draggable.ts for why: avoids a
 * React re-render per pixel of movement).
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

  const apply = useCallback(
    (next: Size) => {
      const clamped = {
        width: clamp(next.width, MIN.width, MAX.width),
        height: clamp(next.height, MIN.height, MAX.height),
      }
      size.current = clamped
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
    resizeHandleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      style: { touchAction: "none" as const },
    },
  }
}

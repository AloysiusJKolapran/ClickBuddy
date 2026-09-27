import { useCallback, useRef, useState } from "react"
import type { Size } from "@/hooks/use-draggable"

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

const MIN: Size = { width: 320, height: 320 }
const MAX: Size = { width: 640, height: 800 }

/** Makes an element resizable via a corner handle, clamped to a sane min/max range. */
export function useResizable(initial: Size) {
  const [size, setSize] = useState<Size>(initial)
  const drag = useRef<{
    startX: number
    startY: number
    originWidth: number
    originHeight: number
  } | null>(null)

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault()
      e.stopPropagation()
      drag.current = {
        startX: e.clientX,
        startY: e.clientY,
        originWidth: size.width,
        originHeight: size.height,
      }
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    [size]
  )

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (!drag.current) return
    const { startX, startY, originWidth, originHeight } = drag.current
    setSize({
      width: clamp(originWidth + (e.clientX - startX), MIN.width, MAX.width),
      height: clamp(originHeight + (e.clientY - startY), MIN.height, MAX.height),
    })
  }, [])

  const onPointerUp = useCallback((e: React.PointerEvent<HTMLElement>) => {
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }, [])

  return {
    size,
    resizeHandleProps: { onPointerDown, onPointerMove, onPointerUp },
  }
}

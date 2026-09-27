import { useCallback, useRef, useState } from "react"

export interface Position {
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

/** Makes an element (via the returned pointer handlers) draggable, clamped to the viewport. */
export function useDraggable(initial: Position, size: Size) {
  const [position, setPosition] = useState<Position>(initial)
  const drag = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)

  const clampToViewport = useCallback(
    (pos: Position): Position => ({
      x: clamp(pos.x, 8, window.innerWidth - size.width - 8),
      y: clamp(pos.y, 8, window.innerHeight - size.height - 8),
    }),
    [size.width, size.height]
  )

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault()
      drag.current = {
        startX: e.clientX,
        startY: e.clientY,
        originX: position.x,
        originY: position.y,
      }
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    [position]
  )

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!drag.current) return
      const { startX, startY, originX, originY } = drag.current
      setPosition(
        clampToViewport({
          x: originX + (e.clientX - startX),
          y: originY + (e.clientY - startY),
        })
      )
    },
    [clampToViewport]
  )

  const onPointerUp = useCallback((e: React.PointerEvent<HTMLElement>) => {
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }, [])

  return {
    position,
    setPosition: (pos: Position) => setPosition(clampToViewport(pos)),
    dragHandleProps: { onPointerDown, onPointerMove, onPointerUp },
  }
}

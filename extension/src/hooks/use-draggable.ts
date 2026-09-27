import { useCallback, useRef } from "react"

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

/**
 * Makes an element draggable by writing `left`/`top` straight to its style
 * on every pointer move instead of going through React state — a state
 * update per pixel was re-rendering the whole sidebar (messages, dropdowns,
 * scroll area) on every frame and made dragging feel laggy.
 */
export function useDraggable(
  elementRef: React.RefObject<HTMLElement | null>,
  initial: Position,
  getSize: () => Size
) {
  const position = useRef<Position>(initial)
  const drag = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)

  const clampToViewport = useCallback(
    (pos: Position): Position => {
      const size = getSize()
      return {
        x: clamp(pos.x, 8, window.innerWidth - size.width - 8),
        y: clamp(pos.y, 8, window.innerHeight - size.height - 8),
      }
    },
    [getSize]
  )

  const apply = useCallback(
    (pos: Position) => {
      const clamped = clampToViewport(pos)
      position.current = clamped
      const el = elementRef.current
      if (el) {
        el.style.left = `${clamped.x}px`
        el.style.top = `${clamped.y}px`
      }
    },
    [clampToViewport, elementRef]
  )

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault()
    drag.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: position.current.x,
      originY: position.current.y,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }, [])

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!drag.current) return
      const { startX, startY, originX, originY } = drag.current
      apply({
        x: originX + (e.clientX - startX),
        y: originY + (e.clientY - startY),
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
    getPosition: () => position.current,
    reclamp: () => apply(position.current),
    dragHandleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      style: { touchAction: "none" as const },
    },
  }
}

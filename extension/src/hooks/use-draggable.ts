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
 * Makes an element draggable via `transform: translate(...)` instead of
 * `left`/`top` — translate is compositor-only (no layout/paint recalc), and
 * writes are batched to one per animation frame, so dragging stays smooth
 * even on pages with a lot of surrounding DOM. Bypasses React state entirely
 * during the drag (a state update per pixel was re-rendering the whole
 * sidebar — messages, dropdowns, scroll area — on every frame).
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
  const rafId = useRef<number | null>(null)
  const pendingPosition = useRef<Position | null>(null)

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

  const paint = useCallback(() => {
    rafId.current = null
    const pos = pendingPosition.current
    if (!pos) return
    position.current = pos
    const el = elementRef.current
    if (el) {
      el.style.transform = `translate(${pos.x}px, ${pos.y}px)`
    }
  }, [elementRef])

  const apply = useCallback(
    (pos: Position) => {
      pendingPosition.current = clampToViewport(pos)
      if (rafId.current === null) {
        rafId.current = requestAnimationFrame(paint)
      }
    },
    [clampToViewport, paint]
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

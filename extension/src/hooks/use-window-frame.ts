import { useCallback, useRef } from "react"

export interface Frame {
  x: number
  y: number
  width: number
  height: number
}

/** A cardinal/intercardinal edge to resize from — dragging "w" or "n" moves
 * position as well as size, since the *opposite* edge has to stay put. */
export type ResizeDirection = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw"

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

const MIN_WIDTH = 360
const MIN_HEIGHT = 320
// Extra clearance at the bottom specifically, so the composer never sits
// flush against the OS taskbar / a browser bottom overlay.
const EDGE_MARGIN = { top: 8, right: 8, bottom: 28, left: 8 }

function getMaxSize() {
  return {
    width: Math.max(MIN_WIDTH, window.innerWidth - EDGE_MARGIN.left - EDGE_MARGIN.right),
    height: Math.max(MIN_HEIGHT, window.innerHeight - EDGE_MARGIN.top - EDGE_MARGIN.bottom),
  }
}

function clampFrame(frame: Frame): Frame {
  const max = getMaxSize()
  const width = clamp(frame.width, MIN_WIDTH, max.width)
  const height = clamp(frame.height, MIN_HEIGHT, max.height)
  const x = clamp(frame.x, EDGE_MARGIN.left, window.innerWidth - width - EDGE_MARGIN.right)
  const y = clamp(frame.y, EDGE_MARGIN.top, window.innerHeight - height - EDGE_MARGIN.bottom)
  return { x, y, width, height }
}

/** The bottom-right corner, a comfortable margin up from the very edge. */
export function defaultBottomRightFrame(size: { width: number; height: number }): Frame {
  return clampFrame({
    x: window.innerWidth - size.width - 24,
    y: window.innerHeight - size.height - 24,
    ...size,
  })
}

/**
 * Combines move + 8-direction resize into one hook, since resizing from the
 * left/top edge has to reposition the box too (the opposite edge stays put)
 * — something separate move/resize hooks can't express. Writes transform +
 * width/height straight to the DOM (batched to one paint per animation
 * frame) instead of through React state, so dragging/resizing doesn't
 * re-render the whole sidebar on every pixel of movement.
 */
export function useWindowFrame(elementRef: React.RefObject<HTMLElement | null>, initial: Frame) {
  const frame = useRef<Frame>(clampFrame(initial))
  const drag = useRef<{
    startX: number
    startY: number
    origin: Frame
    mode: "move" | ResizeDirection
  } | null>(null)
  const rafId = useRef<number | null>(null)
  const pending = useRef<Frame | null>(null)

  const paint = useCallback(() => {
    rafId.current = null
    const next = pending.current
    if (!next) return
    frame.current = next
    const el = elementRef.current
    if (el) {
      el.style.transform = `translate(${next.x}px, ${next.y}px)`
      el.style.width = `${next.width}px`
      el.style.height = `${next.height}px`
    }
  }, [elementRef])

  const schedule = useCallback(
    (next: Frame) => {
      pending.current = clampFrame(next)
      if (rafId.current === null) rafId.current = requestAnimationFrame(paint)
    },
    [paint]
  )

  const setFrame = useCallback(
    (next: Frame) => {
      if (rafId.current !== null) {
        cancelAnimationFrame(rafId.current)
        rafId.current = null
      }
      const clamped = clampFrame(next)
      frame.current = clamped
      pending.current = null
      const el = elementRef.current
      if (el) {
        el.style.transform = `translate(${clamped.x}px, ${clamped.y}px)`
        el.style.width = `${clamped.width}px`
        el.style.height = `${clamped.height}px`
      }
    },
    [elementRef]
  )

  const onMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!drag.current) return
      const { startX, startY, origin, mode } = drag.current
      const dx = e.clientX - startX
      const dy = e.clientY - startY

      if (mode === "move") {
        schedule({ ...origin, x: origin.x + dx, y: origin.y + dy })
        return
      }

      const max = getMaxSize()
      let { x, y, width, height } = origin

      // Clamp size to MIN/MAX *before* deriving position from it, so the
      // opposite edge stays exactly put even once a drag hits a size limit
      // (deriving position from the raw, unclamped delta would let the box
      // "jump" the instant a limit is hit).
      if (mode.includes("e")) {
        width = clamp(origin.width + dx, MIN_WIDTH, max.width)
      }
      if (mode.includes("w")) {
        width = clamp(origin.width - dx, MIN_WIDTH, max.width)
        x = origin.x + origin.width - width
      }
      if (mode.includes("s")) {
        height = clamp(origin.height + dy, MIN_HEIGHT, max.height)
      }
      if (mode.includes("n")) {
        height = clamp(origin.height - dy, MIN_HEIGHT, max.height)
        y = origin.y + origin.height - height
      }

      schedule({ x, y, width, height })
    },
    [schedule]
  )

  const onUp = useCallback((e: React.PointerEvent<HTMLElement>) => {
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }, [])

  const beginDrag = useCallback((mode: "move" | ResizeDirection) => {
    return (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault()
      if (mode !== "move") e.stopPropagation()
      drag.current = { startX: e.clientX, startY: e.clientY, origin: frame.current, mode }
      e.currentTarget.setPointerCapture(e.pointerId)
    }
  }, [])

  function handleProps(mode: "move" | ResizeDirection) {
    return {
      onPointerDown: beginDrag(mode),
      onPointerMove: onMove,
      onPointerUp: onUp,
      style: { touchAction: "none" as const },
    }
  }

  return {
    getFrame: () => frame.current,
    setFrame,
    reclamp: () => schedule(frame.current),
    moveHandleProps: handleProps("move"),
    resizeHandleProps: (direction: ResizeDirection) => handleProps(direction),
  }
}

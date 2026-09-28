import { useCallback, useRef } from "react"

export interface Frame {
  x: number
  y: number
  width: number
  height: number
}

export interface Size {
  width: number
  height: number
}

/** A cardinal/intercardinal edge to resize from — dragging "w" or "n" moves
 * position as well as size, since the *opposite* edge has to stay put. */
export type ResizeDirection = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw"

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

export const NORMAL_MIN_SIZE: Size = { width: 360, height: 320 }
// Extra clearance at the bottom specifically, so the composer never sits
// flush against the OS taskbar / a browser bottom overlay.
const EDGE_MARGIN = { top: 8, right: 8, bottom: 28, left: 8 }

function getMaxSize(min: Size) {
  return {
    width: Math.max(min.width, window.innerWidth - EDGE_MARGIN.left - EDGE_MARGIN.right),
    height: Math.max(min.height, window.innerHeight - EDGE_MARGIN.top - EDGE_MARGIN.bottom),
  }
}

// `min` is a parameter (not a constant) because the minimized pill uses a
// much smaller one — without this, setting the pill's frame would just get
// silently clamped straight back up to the normal 360x320 minimum.
function clampFrame(frame: Frame, min: Size): Frame {
  const max = getMaxSize(min)
  const width = clamp(frame.width, min.width, max.width)
  const height = clamp(frame.height, min.height, max.height)
  const x = clamp(frame.x, EDGE_MARGIN.left, window.innerWidth - width - EDGE_MARGIN.right)
  const y = clamp(frame.y, EDGE_MARGIN.top, window.innerHeight - height - EDGE_MARGIN.bottom)
  return { x, y, width, height }
}

export type Corner = "bottom-right" | "bottom-left" | "top-right" | "top-left"

/** Where the widget first appears on a fresh page — a comfortable margin in from whichever corner, per the user's layout preference. */
export function defaultCornerFrame(size: Size, corner: Corner = "bottom-right"): Frame {
  const x = corner.endsWith("right") ? window.innerWidth - size.width - 24 : 24
  const y = corner.startsWith("bottom") ? window.innerHeight - size.height - 24 : 24
  return clampFrame({ x, y, ...size }, NORMAL_MIN_SIZE)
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
  const frame = useRef<Frame>(clampFrame(initial, NORMAL_MIN_SIZE))
  // Sticky for as long as the caller doesn't change it (e.g. while minimized)
  // — so dragging the minimized pill around doesn't get re-clamped back up
  // to the normal minimum on every pointermove.
  const minSize = useRef<Size>(NORMAL_MIN_SIZE)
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
      pending.current = clampFrame(next, minSize.current)
      if (rafId.current === null) rafId.current = requestAnimationFrame(paint)
    },
    [paint]
  )

  const setFrame = useCallback(
    (next: Frame, opts?: { minSize?: Size }) => {
      if (opts?.minSize) minSize.current = opts.minSize
      if (rafId.current !== null) {
        cancelAnimationFrame(rafId.current)
        rafId.current = null
      }
      const clamped = clampFrame(next, minSize.current)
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

      const min = minSize.current
      const max = getMaxSize(min)
      let { x, y, width, height } = origin

      // Clamp size to MIN/MAX *before* deriving position from it, so the
      // opposite edge stays exactly put even once a drag hits a size limit
      // (deriving position from the raw, unclamped delta would let the box
      // "jump" the instant a limit is hit).
      if (mode.includes("e")) {
        width = clamp(origin.width + dx, min.width, max.width)
      }
      if (mode.includes("w")) {
        width = clamp(origin.width - dx, min.width, max.width)
        x = origin.x + origin.width - width
      }
      if (mode.includes("s")) {
        height = clamp(origin.height + dy, min.height, max.height)
      }
      if (mode.includes("n")) {
        height = clamp(origin.height - dy, min.height, max.height)
        y = origin.y + origin.height - height
      }

      schedule({ x, y, width, height })
    },
    [schedule]
  )

  const endDrag = useCallback((e: React.PointerEvent<HTMLElement>) => {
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
      onPointerUp: endDrag,
      // If the browser cancels the pointer sequence for any reason (e.g. an
      // OS-level gesture interrupting it) instead of a normal pointerup,
      // this is the only other event guaranteed to fire — without it, drag
      // state can get stuck and the handle stops responding until reload.
      onPointerCancel: endDrag,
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

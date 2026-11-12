import type { MaybeRefOrGetter } from 'vue'
import { toValue } from 'vue'

export type OverlayKind = 'modal' | 'anchored'

export interface OverlayStackEntry {
  readonly id: number
  kind: OverlayKind
  /** Whether an event belongs to this overlay or its anchor. */
  contains?: (event: Event) => boolean
  onEscape?: () => void
  closeOnEscape?: MaybeRefOrGetter<boolean>
  onOutside?: () => void
  closeOnOutside?: MaybeRefOrGetter<boolean>
  /** Whether disabling this layer's dismissal also blocks lower layers. Default `true`. */
  dismissalBarrier?: MaybeRefOrGetter<boolean>
  /** Modal-only focus trap. It runs only when no interactive anchored layer is above it. */
  trapFocus?: (event: KeyboardEvent) => void
  /** Restore focus when this modal becomes the top focus-owned layer again. */
  focus?: (preferred?: HTMLElement | null) => void
  /** Tooltips are layered but should not suspend the modal focus trap. */
  focusNeutral?: boolean
}

export type OverlayStackRegistration = Omit<OverlayStackEntry, 'id'>

const stack: OverlayStackEntry[] = []
let nextOverlayId = 0

function resolveFlag(value: MaybeRefOrGetter<boolean> | undefined, fallback: boolean) {
  return value === undefined ? fallback : Boolean(toValue(value))
}

export function isOverlayEventInside(event: Event, elements: Array<HTMLElement | null | undefined>) {
  const path = event.composedPath()
  const target = event.target
  return elements.some((element) => {
    if (!element) return false
    if (path.includes(element)) return true
    return target instanceof Node && element.contains(target)
  })
}

export function getTopFocusOverlay() {
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    const entry = stack[index]!
    if (!entry.focusNeutral) return entry
  }
  return null
}

export function isTopFocusOverlay(entry: OverlayStackEntry) {
  return getTopFocusOverlay() === entry
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    for (let index = stack.length - 1; index >= 0; index -= 1) {
      const entry = stack[index]!
      if (!entry.onEscape) continue
      if (resolveFlag(entry.closeOnEscape, true)) {
        event.preventDefault()
        event.stopPropagation()
        entry.onEscape()
        return
      }
      if (resolveFlag(entry.dismissalBarrier, true)) return
    }
  }

  if (event.key === 'Tab') getTopFocusOverlay()?.trapFocus?.(event)
}

function onDocumentPointerDown(event: PointerEvent) {
  const entries = [...stack]
  let containingIndex = -1
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    if (entries[index]!.contains?.(event)) {
      containingIndex = index
      break
    }
  }

  // Clicking a lower layer dismisses only layers above it. Clicking outside
  // every layer dismisses the complete anchored branch, from top to bottom.
  for (let index = entries.length - 1; index > containingIndex; index -= 1) {
    const entry = entries[index]!
    if (!entry.onOutside) continue
    if (!stack.includes(entry)) continue
    if (!resolveFlag(entry.closeOnOutside, true)) {
      if (resolveFlag(entry.dismissalBarrier, true)) break
      continue
    }
    entry.onOutside()
  }
}

export function registerOverlay(registration: OverlayStackRegistration): OverlayStackEntry {
  const entry: OverlayStackEntry = { ...registration, id: ++nextOverlayId }
  stack.push(entry)
  if (stack.length === 1 && typeof document !== 'undefined') {
    document.addEventListener('keydown', onDocumentKeydown, true)
    document.addEventListener('pointerdown', onDocumentPointerDown, true)
  }
  return entry
}

export function unregisterOverlay(entry: OverlayStackEntry) {
  const index = stack.indexOf(entry)
  if (index === -1) return
  stack.splice(index, 1)
  if (stack.length === 0 && typeof document !== 'undefined') {
    document.removeEventListener('keydown', onDocumentKeydown, true)
    document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  }
}

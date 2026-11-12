import type { CSSProperties, MaybeRefOrGetter, Ref, WatchSource } from 'vue'
import type { OverlayStackEntry } from './overlayStack'
import { computed, nextTick, onUnmounted, ref, toValue, watch } from 'vue'
import { useMConfig } from './config'
import {
  getTopFocusOverlay,
  isOverlayEventInside,
  isTopFocusOverlay,
  registerOverlay,
  unregisterOverlay,
} from './overlayStack'

const FOCUSABLE =
  'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])'

export interface UseModalOverlayOptions {
  /** Whether the overlay is open. */
  open: WatchSource<boolean>
  /** Root element that should trap focus (dialog panel). */
  container: Ref<HTMLElement | null>
  /** Called on Escape when enabled. */
  onEscape?: () => void
  closeOnEsc?: MaybeRefOrGetter<boolean>
  /** Lock document body scroll while open. */
  blockScroll?: MaybeRefOrGetter<boolean>
  /** Move focus into the container when opened. */
  autoFocus?: boolean
  onOpen?: () => void
  onClose?: () => void
}

interface OverlayRecord {
  options: UseModalOverlayOptions
  previouslyFocused: HTMLElement | null
  scrollLocked: boolean
}

let scrollLockCount = 0
let previousBodyOverflow = ''

function resolveFlag(value: MaybeRefOrGetter<boolean> | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback
  return Boolean(toValue(value))
}

function getFocusable(record: OverlayRecord): HTMLElement[] {
  const root = record.options.container.value
  if (!root) return []
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) => !element.hasAttribute('disabled') && element.getAttribute('aria-hidden') !== 'true',
  )
}

function focusOverlay(record: OverlayRecord, preferred?: HTMLElement | null) {
  const root = record.options.container.value
  if (!root) return
  const preferredTarget = preferred?.isConnected && root.contains(preferred) ? preferred : null
  const target = preferredTarget ?? getFocusable(record)[0] ?? root
  target.focus()
}

function trapFocus(record: OverlayRecord, event: KeyboardEvent) {
  const root = record.options.container.value
  const focusable = getFocusable(record)
  if (focusable.length === 0) {
    event.preventDefault()
    root?.focus()
    return
  }

  const first = focusable[0]!
  const last = focusable[focusable.length - 1]!
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const focusOutside = !root?.contains(active)
  if (event.shiftKey && (active === first || focusOutside)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && (active === last || focusOutside)) {
    event.preventDefault()
    first.focus()
  }
}

function acquireScrollLock(record: OverlayRecord) {
  if (record.scrollLocked || typeof document === 'undefined') return
  if (scrollLockCount === 0) previousBodyOverflow = document.body.style.overflow
  scrollLockCount += 1
  record.scrollLocked = true
  document.body.style.overflow = 'hidden'
}

function releaseScrollLock(record: OverlayRecord) {
  if (!record.scrollLocked) return
  record.scrollLocked = false
  scrollLockCount -= 1
  if (scrollLockCount === 0 && typeof document !== 'undefined') {
    document.body.style.overflow = previousBodyOverflow
    previousBodyOverflow = ''
  }
}

/**
 * Shared modal overlay behavior: Esc, optional scroll lock, focus restore, basic focus trap.
 * Anchored popups (Select/Menu) should use useAnchoredOverlay instead.
 */
export function useModalOverlay(options: UseModalOverlayOptions) {
  const config = useMConfig()
  const record: OverlayRecord = {
    options,
    previouslyFocused: null,
    scrollLocked: false,
  }
  const layer = ref(0)
  let entry: OverlayStackEntry | null = null
  let opened = false
  let activationId = 0

  async function activate() {
    if (opened || typeof document === 'undefined') return
    opened = true
    const currentActivation = ++activationId
    record.previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    entry = registerOverlay({
      kind: 'modal',
      contains: (event) => isOverlayEventInside(event, [options.container.value]),
      onEscape: () => options.onEscape?.(),
      closeOnEscape: options.closeOnEsc,
      trapFocus: (event) => trapFocus(record, event),
      focus: (preferred) => focusOverlay(record, preferred),
    })
    layer.value = entry.id
    if (resolveFlag(options.blockScroll, false)) acquireScrollLock(record)
    options.onOpen?.()

    if (options.autoFocus !== false) {
      await nextTick()
      if (!opened || currentActivation !== activationId || !entry || !isTopFocusOverlay(entry)) return
      focusOverlay(record)
    }
  }

  function deactivate() {
    if (!opened || typeof document === 'undefined') return
    opened = false
    activationId += 1

    const wasTop = entry ? isTopFocusOverlay(entry) : false
    if (entry) unregisterOverlay(entry)
    entry = null
    releaseScrollLock(record)

    const previouslyFocused = record.previouslyFocused
    record.previouslyFocused = null
    const nextTop = getTopFocusOverlay()
    options.onClose?.()

    if (!wasTop || getTopFocusOverlay() !== nextTop) return
    if (nextTop) nextTop.focus?.(previouslyFocused)
    else if (previouslyFocused?.isConnected) previouslyFocused.focus()
  }

  watch(
    () => resolveFlag(options.blockScroll, false),
    (shouldLock) => {
      if (!opened) return
      if (shouldLock) acquireScrollLock(record)
      else releaseScrollLock(record)
    },
  )

  watch(
    options.open,
    (isOpen, wasOpen) => {
      if (isOpen) void activate()
      else if (wasOpen) deactivate()
    },
    { immediate: true },
  )

  onUnmounted(() => deactivate())

  const layerStyle = computed<CSSProperties>(() => {
    if (layer.value === 0) return {}
    return { zIndex: (config.value.zIndex ?? 1000) + layer.value }
  })

  return { activate, deactivate, layerStyle }
}

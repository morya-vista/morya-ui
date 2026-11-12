import type { CSSProperties, MaybeRefOrGetter, Ref, WatchSource } from 'vue'
import type { OverlayStackEntry } from './overlayStack'
import { computed, onBeforeUnmount, ref, toValue, watch } from 'vue'
import { useMConfig } from './config'
import { isOverlayEventInside, registerOverlay, unregisterOverlay } from './overlayStack'

export type AnchoredOverlayDismissReason = 'escape' | 'outside'

export interface UseAnchoredOverlayOptions {
  open: WatchSource<boolean>
  container: Ref<HTMLElement | null>
  anchor?: MaybeRefOrGetter<HTMLElement | null | undefined>
  onDismiss?: (reason: AnchoredOverlayDismissReason) => void
  closeOnEscape?: MaybeRefOrGetter<boolean>
  closeOnOutside?: MaybeRefOrGetter<boolean>
  /** Inline layers can opt out of blocking lower layers when their own dismissal is disabled. */
  dismissalBarrier?: MaybeRefOrGetter<boolean>
  /** Keep hover-only content out of keyboard/focus ownership. */
  focusNeutral?: boolean
}

/** Shared layering and dismissal behavior for non-modal, anchored overlays. */
export function useAnchoredOverlay(options: UseAnchoredOverlayOptions) {
  const config = useMConfig()
  const layer = ref(0)
  let entry: OverlayStackEntry | null = null

  function activate() {
    if (entry || typeof document === 'undefined') return
    entry = registerOverlay({
      kind: 'anchored',
      contains: (event) => isOverlayEventInside(event, [options.container.value, toValue(options.anchor)]),
      onEscape: options.onDismiss ? () => options.onDismiss!('escape') : undefined,
      closeOnEscape: options.closeOnEscape,
      onOutside: options.onDismiss ? () => options.onDismiss!('outside') : undefined,
      closeOnOutside: options.closeOnOutside,
      dismissalBarrier: options.dismissalBarrier,
      focusNeutral: options.focusNeutral,
    })
    layer.value = entry.id
  }

  function deactivate() {
    if (!entry) return
    unregisterOverlay(entry)
    entry = null
  }

  watch(
    options.open,
    (open) => {
      if (open) activate()
      else deactivate()
    },
    { immediate: true },
  )

  onBeforeUnmount(deactivate)

  const layerStyle = computed<CSSProperties>(() => {
    if (layer.value === 0) return {}
    return { zIndex: (config.value.zIndex ?? 1000) + layer.value }
  })

  return { activate, deactivate, layerStyle }
}

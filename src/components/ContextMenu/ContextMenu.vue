<script setup lang="ts">

import type { ContextMenuItem, ContextMenuPosition, ContextMenuProps } from './types'
import { computed, nextTick, onBeforeUnmount, ref, useAttrs, watch } from 'vue'
import { useMConfig } from '../../shared/config'
import { isOverlayTeleported, resolveOverlayTeleport } from '../../shared/overlay'
import { isOverlayEventInside } from '../../shared/overlayStack'
import { useAnchoredOverlay } from '../../shared/useAnchoredOverlay'
import { useRootParts } from '../../shared/useComponentAttrs'
import { useFloatingViewportSync } from '../../shared/useFloatingViewportSync'
import { useMotionTransition } from '../../theme/useMotionTransition'
import MScrollbar from '../Scrollbar/Scrollbar.vue'
import ContextMenuNodes from './ContextMenuNodes.vue'
defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<Omit<ContextMenuProps, 'modelValue' | 'position'>>(), {
  transition: undefined,
  teleport: true,
})
const modelValue = defineModel<boolean>({ default: false })
const position = defineModel<ContextMenuPosition>('position')
const attrs = useAttrs()
const { rootAttrs } = useRootParts(attrs, () => props.pt)

const config = useMConfig()
const { transitionName, transitionCss } = useMotionTransition({
  role: 'popup',
  local: () => props.transition,
  componentName: 'ContextMenu',
  fallback: 'scale-fade',
})
const root = ref<HTMLElement | null>(null)
const anchor = ref<HTMLElement | null>(null)
const localPosition = ref<ContextMenuPosition>({ x: 0, y: 0 })
const teleportTarget = computed(() => resolveOverlayTeleport(props, config.value.appendTo))
const teleported = computed(() => isOverlayTeleported(props, config.value.appendTo))

const menuStyle = computed(() => {
  const pos = position.value ?? localPosition.value
  return {
    left: `${pos.x}px`,
    top: `${pos.y}px`,
  }
})

function onContextMenu(event: MouseEvent) {
  if (!props.model.length) return
  show(event)
}

function hide() {
  modelValue.value = false
}

function show(event: MouseEvent | ContextMenuPosition) {
  const next =
    'clientX' in event
      ? { x: event.clientX, y: event.clientY }
      : { x: event.x, y: event.y }
  if ('preventDefault' in event) event.preventDefault()
  if ('stopPropagation' in event) event.stopPropagation()
  localPosition.value = next
  position.value = next
  modelValue.value = true
}

function activate(item: ContextMenuItem) {
  if (item.disabled || item.separator) return
  item.command?.()
  hide()
}

function isContextMenuEventInside(event: MouseEvent) {
  if (isOverlayEventInside(event, [anchor.value, root.value])) return true
  return event.composedPath().some(
    (node) => node instanceof Element && node.matches('.m-context-menu__submenu'),
  )
}

function onDocumentContextMenu(event: MouseEvent) {
  if (modelValue.value && !isContextMenuEventInside(event)) hide()
}

/** Keep the panel open when scrolling inside the menu or a teleported submenu. */
function isScrollInsideMenu(event?: Event) {
  if (!event || event.type !== 'scroll') return false
  const target = event.target
  if (!(target instanceof Node)) return false
  if (root.value?.contains(target)) return true
  if (target instanceof Element) {
    return Boolean(target.closest('.m-context-menu, .m-context-menu__submenu'))
  }
  return false
}

function onViewportChange(event?: Event) {
  if (!modelValue.value || isScrollInsideMenu(event)) return
  hide()
}

let contextMenuListenerToken = 0

watch(
  modelValue,
  (open) => {
    const token = ++contextMenuListenerToken
    document.removeEventListener('contextmenu', onDocumentContextMenu)
    if (!open) return

    nextTick(() => {
      if (token === contextMenuListenerToken && modelValue.value) {
        document.addEventListener('contextmenu', onDocumentContextMenu)
      }
    })
  },
  { immediate: true },
)

const { layerStyle } = useAnchoredOverlay({
  open: modelValue,
  container: root,
  anchor,
  onDismiss: hide,
})

useFloatingViewportSync(modelValue, onViewportChange)

onBeforeUnmount(() => {
  contextMenuListenerToken += 1
  document.removeEventListener('contextmenu', onDocumentContextMenu)
})

defineExpose({ show, hide })
</script>

<template>
  <div ref="anchor" v-bind="rootAttrs" class="m-context-menu-anchor" @contextmenu="onContextMenu">
    <slot />
  </div>
  <Teleport :to="teleportTarget.to" :disabled="teleportTarget.disabled">
    <Transition :name="transitionName" :css="transitionCss">
      <div
        v-if="modelValue"
        ref="root"
        class="m-context-menu"
        :class="{ 'm-context-menu--teleported': teleported }"
        role="menu"
        :style="[menuStyle, layerStyle]"
        @click.stop
      >
        <MScrollbar
          class="m-context-menu__scroll"
          fit-content
          wrap-class="m-context-menu__scroll-wrap"
          view-class="m-context-menu__scroll-view"
        >
          <ContextMenuNodes :items="model" @activate="activate" />
        </MScrollbar>
      </div>
    </Transition>
  </Teleport>
</template>

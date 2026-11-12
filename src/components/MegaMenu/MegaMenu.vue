<script setup lang="ts">

import type { MegaMenuItem, MegaMenuProps } from './types'
import { computed, nextTick, ref, useAttrs, watch } from 'vue'
import { useMLocale } from '../../locale'
import { useMConfig } from '../../shared/config'
import { resolveMenuIcon, resolveMenuIconComponent } from '../../shared/menu'
import { isOverlayTeleported, resolveOverlayTeleport } from '../../shared/overlay'
import { computeFloatingOverlayStyle } from '../../shared/overlayPlacement'
import { useAnchoredOverlay } from '../../shared/useAnchoredOverlay'
import { useRootParts } from '../../shared/useComponentAttrs'
import { useFloatingViewportSync } from '../../shared/useFloatingViewportSync'
import { useMenuKeyboard } from '../../shared/useMenuKeyboard'
import { useMotionTransition } from '../../theme/useMotionTransition'
import MIcon from '../Icon/Icon.vue'
defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<MegaMenuProps>(), {
  transition: undefined,
  model: () => [],
  selectedKey: null,
  teleport: true,
})

const emit = defineEmits<{
  (event: 'update:selectedKey', value: string | null): void
  (event: 'select', item: MegaMenuItem): void
}>()
const attrs = useAttrs()
const { rootAttrs } = useRootParts(attrs, () => props.pt)

const config = useMConfig()
const { transitionName, transitionCss } = useMotionTransition({
  role: 'popup',
  local: () => props.transition,
  componentName: 'MegaMenu',
  fallback: 'scale-fade',
})
const locale = useMLocale()
const openIndex = ref<number | null>(null)
const root = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const triggerEls = ref<(HTMLElement | null)[]>([])
const panelStyle = ref<Record<string, string>>({})
const teleportTarget = computed(() => resolveOverlayTeleport(props, config.value.appendTo))
const teleported = computed(() => isOverlayTeleported(props, config.value.appendTo))

function setTriggerRef(el: unknown, index: number) {
  triggerEls.value[index] = el instanceof HTMLElement ? el : null
}

function updatePanelPosition() {
  if (!teleported.value || openIndex.value == null) return
  const trigger = triggerEls.value[openIndex.value]
  if (!trigger) return
  const rect = trigger.getBoundingClientRect()
  panelStyle.value = computeFloatingOverlayStyle(rect, 'bottom-start', { gap: 4 })
}

function itemKey(item: MegaMenuItem) {
  return item.key ?? item.label
}

function isSelected(item: MegaMenuItem) {
  return Boolean(props.selectedKey && itemKey(item) === props.selectedKey)
}

function iconOf(item: MegaMenuItem) {
  return typeof item.icon === 'string' ? resolveMenuIcon(item.icon) : undefined
}

function iconComponentOf(item: MegaMenuItem) {
  return resolveMenuIconComponent(item.icon)
}

function hasIcon(item: MegaMenuItem) {
  return Boolean(iconOf(item) || iconComponentOf(item))
}

function pick(item: MegaMenuItem) {
  if (item.disabled) return
  item.command?.()
  emit('update:selectedKey', itemKey(item))
  emit('select', item)
}

const openLinks = computed<MegaMenuItem[]>(() =>
  openIndex.value != null ? (props.model[openIndex.value]?.items ?? []).flat() : [],
)

const topKeyboard = useMenuKeyboard({
  itemCount: () => props.model.length,
  isItemDisabled: (index) => Boolean(props.model[index]?.disabled),
  orientation: 'horizontal',
  initialActiveIndex: 0,
  onActivate: (index) => {
    const item = props.model[index]
    if (item) toggle(index, item)
  },
})

function toggle(index: number, item: MegaMenuItem) {
  if (item.disabled) return
  topKeyboard.setActive(index)
  if (!item.items?.length) {
    pick(item)
    closePanel()
    return
  }
  openIndex.value = openIndex.value === index ? null : index
  if (openIndex.value != null) void nextTick(() => updatePanelPosition())
}

const panelKeyboard = useMenuKeyboard({
  itemCount: () => openLinks.value.length,
  isItemDisabled: (index) => Boolean(openLinks.value[index]?.disabled),
  enabled: () => openIndex.value != null,
  onActivate: (index) => {
    const item = openLinks.value[index]
    if (item) activateChild(item)
  },
})

function focusTop(index: number) {
  triggerEls.value[index]?.focus({ preventScroll: true })
}

function setPanelRef(el: unknown) {
  panel.value = el instanceof HTMLElement ? el : null
}

function focusActiveLink() {
  const index = panelKeyboard.activeIndex.value
  if (index < 0) return
  const link = panel.value?.querySelectorAll<HTMLElement>('.m-mega-menu__link')[index]
  link?.focus({ preventScroll: true })
}

function panelLinkTabindex(columnIndex: number, childIndex: number) {
  const columns = openIndex.value != null ? (props.model[openIndex.value]?.items ?? []) : []
  let flatIndex = childIndex
  for (let i = 0; i < columnIndex; i++) flatIndex += columns[i]?.length ?? 0
  return panelKeyboard.tabindexFor(flatIndex)
}

function closePanel(restoreFocus = false) {
  const index = openIndex.value
  openIndex.value = null
  panelKeyboard.reset()
  if (restoreFocus && index != null) focusTop(index)
}

function openPanel(index: number, focusFirst = false) {
  openIndex.value = index
  topKeyboard.setActive(index)
  void nextTick(() => {
    updatePanelPosition()
    if (focusFirst) {
      panelKeyboard.moveFirst()
      focusActiveLink()
    }
  })
}

function moveTopLevel(delta: 1 | -1) {
  topKeyboard.move(delta)
  const index = topKeyboard.activeIndex.value
  const item = props.model[index]
  if (openIndex.value != null) {
    if (item?.items?.length) openPanel(index, true)
    else closePanel()
  }
  focusTop(index)
}

function onTopKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const index = topKeyboard.activeIndex.value
    const item = props.model[index]
    if (item?.items?.length && !item.disabled) openPanel(index, true)
    return
  }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    moveTopLevel(event.key === 'ArrowRight' ? 1 : -1)
    return
  }
  topKeyboard.onKeydown(event)
}

function onPanelKeydown(event: KeyboardEvent) {
  // Keep the event from bubbling to the top-level nav handler.
  event.stopPropagation()
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    moveTopLevel(event.key === 'ArrowRight' ? 1 : -1)
    return
  }
  panelKeyboard.onKeydown(event)
}

function activateChild(item: MegaMenuItem) {
  if (item.disabled) return
  pick(item)
  closePanel(true)
}

watch(topKeyboard.activeIndex, (index) => {
  if (index >= 0 && openIndex.value == null) focusTop(index)
})

watch(panelKeyboard.activeIndex, () => {
  if (openIndex.value != null) focusActiveLink()
})

function onViewportChange() {
  if (openIndex.value != null) updatePanelPosition()
}

useFloatingViewportSync(
  () => openIndex.value != null && teleported.value,
  onViewportChange,
)

const { layerStyle } = useAnchoredOverlay({
  open: () => openIndex.value !== null,
  container: panel,
  anchor: root,
  onDismiss: (reason) => closePanel(reason === 'escape'),
})
</script>

<template>
  <nav v-bind="rootAttrs" ref="root" class="m-mega-menu" :aria-label="locale.megaMenu" @keydown="onTopKeydown">
    <div
      v-for="(item, index) in model"
      :key="`${item.label}-${index}`"
      class="m-mega-menu__item"
      :class="{ 'm-mega-menu__item--open': openIndex === index }"
    >
      <button
        :ref="(el) => setTriggerRef(el, index)"
        type="button"
        class="m-mega-menu__trigger"
        :class="{ 'm-mega-menu__trigger--selected': isSelected(item) }"
        :disabled="item.disabled"
        :tabindex="topKeyboard.tabindexFor(index)"
        :aria-expanded="item.items?.length ? openIndex === index : undefined"
        :aria-haspopup="item.items?.length ? 'menu' : undefined"
        @click.stop="toggle(index, item)"
        @focus="topKeyboard.setActive(index)"
      >
        <span v-if="hasIcon(item)" class="m-mega-menu__icon" aria-hidden="true">
          <MIcon v-if="iconOf(item)" :name="iconOf(item)!" size="sm" />
          <component :is="iconComponentOf(item)" v-else-if="iconComponentOf(item)" />
        </span>
        {{ item.label }}
      </button>
      <Teleport :to="teleportTarget.to" :disabled="teleportTarget.disabled">
        <Transition :name="transitionName" :css="transitionCss">
          <div
            v-if="item.items?.length && openIndex === index"
            :ref="setPanelRef"
            class="m-mega-menu__panel"
            :class="{ 'm-mega-menu__panel--teleported': teleported }"
            :style="[teleported ? panelStyle : undefined, layerStyle]"
            role="menu"
            @keydown="onPanelKeydown"
          >
            <div
              v-for="(column, columnIndex) in item.items"
              :key="columnIndex"
              class="m-mega-menu__column"
            >
              <button
                v-for="(child, childIndex) in column"
                :key="`${child.label}-${childIndex}`"
                type="button"
                class="m-mega-menu__link"
                :class="{ 'm-mega-menu__link--selected': isSelected(child) }"
                role="menuitem"
                :disabled="child.disabled"
                :tabindex="panelLinkTabindex(columnIndex, childIndex)"
                @click.stop="activateChild(child)"
              >
                {{ child.label }}
              </button>
            </div>
          </div>
        </Transition>
      </Teleport>
    </div>
  </nav>
</template>

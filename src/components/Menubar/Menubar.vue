<script setup lang="ts">

import type { MenubarItem, MenubarProps } from './types'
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
import MScrollbar from '../Scrollbar/Scrollbar.vue'
defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<MenubarProps>(), {
  transition: undefined,
  selectedKey: null,
  teleport: true,
})
const emit = defineEmits<{
  (event: 'update:selectedKey', value: string | null): void
  (event: 'select', item: MenubarItem): void
}>()
const attrs = useAttrs()
const { rootAttrs } = useRootParts(attrs, () => props.pt)


const config = useMConfig()
const { transitionName, transitionCss } = useMotionTransition({
  role: 'popup',
  local: () => props.transition,
  componentName: 'Menubar',
  fallback: 'scale-fade',
})
const locale = useMLocale()
const openIndex = ref<number | null>(null)
const root = ref<HTMLElement | null>(null)
const submenu = ref<HTMLElement | null>(null)
const triggerEls = ref<(HTMLElement | null)[]>([])
const submenuStyle = ref<Record<string, string>>({})
const teleportTarget = computed(() => resolveOverlayTeleport(props, config.value.appendTo))
const teleported = computed(() => isOverlayTeleported(props, config.value.appendTo))

function setTriggerRef(el: unknown, index: number) {
  triggerEls.value[index] = el instanceof HTMLElement ? el : null
}

function updateSubmenuPosition() {
  if (!teleported.value || openIndex.value == null) return
  const trigger = triggerEls.value[openIndex.value]
  if (!trigger) return
  const rect = trigger.getBoundingClientRect()
  submenuStyle.value = computeFloatingOverlayStyle(rect, 'bottom-start', {
    gap: 4,
    // --m-menubar-menu-min-width is defined on .m-menubar and does not cross
    // the teleport boundary; reference the root-level shared token instead.
    minWidth: 'var(--m-overlay-menu-min-width, 12rem)',
  })
}

function itemKey(item: MenubarItem) {
  return item.key ?? item.label
}

function isSelected(item: MenubarItem) {
  return Boolean(props.selectedKey && itemKey(item) === props.selectedKey)
}

function iconOf(item: MenubarItem) {
  return typeof item.icon === 'string' ? resolveMenuIcon(item.icon) : undefined
}

function iconComponentOf(item: MenubarItem) {
  return resolveMenuIconComponent(item.icon)
}

function hasIcon(item: MenubarItem) {
  return Boolean(iconOf(item) || iconComponentOf(item))
}

function pick(item: MenubarItem) {
  if (item.disabled) return
  item.command?.()
  emit('update:selectedKey', itemKey(item))
  emit('select', item)
}

const openItems = computed<MenubarItem[]>(() =>
  openIndex.value != null ? (props.model[openIndex.value]?.items ?? []) : [],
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

function toggle(index: number, item: MenubarItem) {
  if (item.disabled) return
  topKeyboard.setActive(index)
  if (!item.items?.length) {
    pick(item)
    openIndex.value = null
    return
  }
  openIndex.value = openIndex.value === index ? null : index
  if (openIndex.value != null) void nextTick(() => updateSubmenuPosition())
}

const subKeyboard = useMenuKeyboard({
  itemCount: () => openItems.value.length,
  isItemDisabled: (index) => Boolean(openItems.value[index]?.disabled),
  enabled: () => openIndex.value != null,
  onActivate: (index) => {
    const item = openItems.value[index]
    if (item) activateChild(item)
  },
})

function focusTop(index: number) {
  triggerEls.value[index]?.focus({ preventScroll: true })
}

function setSubmenuRef(el: unknown) {
  submenu.value = el instanceof HTMLElement ? el : null
}

function focusActiveSubitem() {
  const index = subKeyboard.activeIndex.value
  if (index < 0) return
  const item = submenu.value?.querySelectorAll<HTMLElement>('.m-menubar__subitem')[index]
  item?.focus({ preventScroll: true })
}

function closeSubmenu(restoreFocus = false) {
  const index = openIndex.value
  openIndex.value = null
  subKeyboard.reset()
  if (restoreFocus && index != null) focusTop(index)
}

function openSubmenu(index: number, focusFirst = false) {
  openIndex.value = index
  topKeyboard.setActive(index)
  void nextTick(() => {
    updateSubmenuPosition()
    if (focusFirst) {
      subKeyboard.moveFirst()
      focusActiveSubitem()
    }
  })
}

function moveTopLevel(delta: 1 | -1) {
  topKeyboard.move(delta)
  const index = topKeyboard.activeIndex.value
  const item = props.model[index]
  if (openIndex.value != null) {
    if (item?.items?.length) openSubmenu(index, true)
    else closeSubmenu()
  }
  focusTop(index)
}

function onTopKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const index = topKeyboard.activeIndex.value
    const item = props.model[index]
    if (item?.items?.length && !item.disabled) openSubmenu(index, true)
    return
  }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    moveTopLevel(event.key === 'ArrowRight' ? 1 : -1)
    return
  }
  topKeyboard.onKeydown(event)
}

function onSubmenuKeydown(event: KeyboardEvent) {
  // Keep the event from bubbling to the top-level nav handler.
  event.stopPropagation()
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    moveTopLevel(event.key === 'ArrowRight' ? 1 : -1)
    return
  }
  subKeyboard.onKeydown(event)
}

function activateChild(item: MenubarItem) {
  pick(item)
  closeSubmenu(true)
}

watch(topKeyboard.activeIndex, (index) => {
  if (index >= 0 && openIndex.value == null) focusTop(index)
})

watch(subKeyboard.activeIndex, () => {
  if (openIndex.value != null) focusActiveSubitem()
})

function onViewportChange() {
  if (openIndex.value != null) updateSubmenuPosition()
}

useFloatingViewportSync(
  () => openIndex.value != null && teleported.value,
  onViewportChange,
)

const { layerStyle } = useAnchoredOverlay({
  open: () => openIndex.value !== null,
  container: submenu,
  anchor: root,
  onDismiss: (reason) => closeSubmenu(reason === 'escape'),
})
</script>

<template>
  <nav v-bind="rootAttrs" ref="root" class="m-menubar" :aria-label="locale.menubar" @keydown="onTopKeydown">
    <div v-if="$slots.start" class="m-menubar__start">
      <slot name="start" />
    </div>
    <div
      v-for="(item, index) in model"
      :key="`${item.label}-${index}`"
      class="m-menubar__item"
      :class="{ 'm-menubar__item--open': openIndex === index, 'm-menubar__item--selected': isSelected(item) }"
    >
      <button
        :ref="(el) => setTriggerRef(el, index)"
        type="button"
        class="m-menubar__trigger"
        :class="{ 'm-menubar__trigger--selected': isSelected(item) }"
        :disabled="item.disabled"
        :tabindex="topKeyboard.tabindexFor(index)"
        :aria-expanded="item.items?.length ? openIndex === index : undefined"
        :aria-haspopup="item.items?.length ? 'menu' : undefined"
        @click.stop="toggle(index, item)"
        @focus="topKeyboard.setActive(index)"
      >
        <span v-if="hasIcon(item)" class="m-menubar__icon" aria-hidden="true">
          <MIcon v-if="iconOf(item)" :name="iconOf(item)!" size="sm" />
          <component :is="iconComponentOf(item)" v-else-if="iconComponentOf(item)" />
        </span>
        {{ item.label }}
        <span v-if="item.items?.length" class="m-menubar__caret" aria-hidden="true">
          <MIcon name="chevron-down" size="sm" />
        </span>
      </button>
      <Teleport :to="teleportTarget.to" :disabled="teleportTarget.disabled">
        <Transition :name="transitionName" :css="transitionCss">
          <div
            v-if="item.items?.length && openIndex === index"
            :ref="setSubmenuRef"
            class="m-menubar__submenu"
            :class="{ 'm-menubar__submenu--teleported': teleported }"
            :style="[teleported ? submenuStyle : undefined, layerStyle]"
            role="menu"
            @keydown="onSubmenuKeydown"
          >
            <MScrollbar
              class="m-menubar__submenu-scroll"
              fit-content
              wrap-class="m-menubar__submenu-wrap"
              view-class="m-menubar__submenu-view"
            >
              <button
                v-for="(child, childIndex) in item.items"
                :key="`${child.label}-${childIndex}`"
                type="button"
                class="m-menubar__subitem"
                :class="{ 'm-menubar__subitem--selected': isSelected(child) }"
                role="menuitem"
                :disabled="child.disabled"
                :tabindex="subKeyboard.tabindexFor(childIndex)"
                @click.stop="activateChild(child)"
              >
                <span v-if="hasIcon(child)" class="m-menubar__icon" aria-hidden="true">
                  <MIcon v-if="iconOf(child)" :name="iconOf(child)!" size="sm" />
                  <component :is="iconComponentOf(child)" v-else-if="iconComponentOf(child)" />
                </span>
                {{ child.label }}
              </button>
            </MScrollbar>
          </div>
        </Transition>
      </Teleport>
    </div>
    <div v-if="$slots.end" class="m-menubar__end">
      <slot name="end" />
    </div>
  </nav>
</template>

<script setup lang="ts">

import type { ConfirmPopupProps } from './types'
import { computed, nextTick, ref, useAttrs, watch } from 'vue'
import { useMLocale } from '../../locale'
import { allowAfterGuard } from '../../shared/asyncGuard'
import { useMConfig } from '../../shared/config'
import { isOverlayTeleported, resolveOverlayTeleport } from '../../shared/overlay'
import { computeFloatingOverlayStyle } from '../../shared/overlayPlacement'
import { useAnchoredOverlay } from '../../shared/useAnchoredOverlay'
import { useRootParts } from '../../shared/useComponentAttrs'
import { useFloatingViewportSync } from '../../shared/useFloatingViewportSync'
import { useMotionTransition } from '../../theme/useMotionTransition'
import MButton from '../Button/Button.vue'
import MIcon from '../Icon/Icon.vue'
defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<ConfirmPopupProps>(), {
  transition: undefined,
  modelValue: false,
  target: null,
  position: null,
  placement: 'bottom',
  teleport: true,
})
const emit = defineEmits<{
  (event: 'update:modelValue', value: boolean): void
  (event: 'accept'): void
  (event: 'reject'): void
}>()
const attrs = useAttrs()
const { rootAttrs } = useRootParts(attrs, () => props.pt)


const config = useMConfig()
const { transitionName, transitionCss } = useMotionTransition({
  role: 'popup',
  local: () => props.transition,
  componentName: 'ConfirmPopup',
  fallback: 'scale-fade',
})
const locale = useMLocale()
const panel = ref<HTMLElement | null>(null)
const panelStyle = ref<Record<string, string>>({})
const pending = ref(false)
const teleportTarget = computed(() => resolveOverlayTeleport(props, config.value.appendTo))
const teleported = computed(() => isOverlayTeleported(props, config.value.appendTo))

function close() {
  pending.value = false
  emit('update:modelValue', false)
}

async function accept() {
  if (pending.value) return
  pending.value = true
  try {
    if (!(await allowAfterGuard(props.beforeAccept))) return
    emit('accept')
    close()
  } finally {
    if (pending.value) pending.value = false
  }
}

function reject() {
  if (pending.value) return
  emit('reject')
  close()
}

function updatePosition() {
  if (props.target) {
    const rect = props.target.getBoundingClientRect()
    const placement =
      props.placement === 'top' ||
      props.placement === 'left' ||
      props.placement === 'right'
        ? props.placement
        : 'bottom'
    panelStyle.value = computeFloatingOverlayStyle(rect, placement)
    return
  }
  if (props.position) {
    panelStyle.value = {
      left: `${props.position.left}px`,
      top: `${props.position.top}px`,
    }
    return
  }
  panelStyle.value = {
    left: '50%',
    top: '30%',
    translate: '-50% 0',
  }
}

const { layerStyle } = useAnchoredOverlay({
  open: () => props.modelValue,
  container: panel,
  anchor: () => props.target,
  onDismiss: (reason) => {
    if (pending.value) return
    reject()
    if (reason === 'escape') props.target?.focus({ preventScroll: true })
  },
})

watch(
  () => props.modelValue,
  async (open) => {
    if (open) {
      await nextTick()
      updatePosition()
      panel.value?.focus()
    } else {
      if (panel.value?.contains(document.activeElement)) {
        props.target?.focus({ preventScroll: true })
      }
    }
  },
  { immediate: true },
)

useFloatingViewportSync(
  () => props.modelValue,
  updatePosition,
)

watch(
  () => [props.target, props.position, props.placement] as const,
  () => {
    if (props.modelValue) updatePosition()
  },
)

const visible = computed(() => props.modelValue)
const acceptText = computed(() => props.acceptLabel ?? locale.value.accept)
const rejectText = computed(() => props.rejectLabel ?? locale.value.reject)
const acceptButtonProps = computed(() => {
  const color = props.acceptColor
  if (!color || color === 'primary') return { type: 'primary' as const }
  if (color === 'danger') return { type: 'primary' as const, danger: true }
  return { color, variant: 'solid' as const }
})
</script>

<template>
  <Teleport :to="teleportTarget.to" :disabled="teleportTarget.disabled">
    <Transition :name="transitionName" :css="transitionCss">
      <div
        v-if="visible"
        ref="panel"
        v-bind="rootAttrs"
        class="m-confirm-popup"
        :class="{ 'm-confirm-popup--teleported': teleported }"
        role="alertdialog"
        tabindex="-1"
        :style="[panelStyle, layerStyle]"
      >
        <div class="m-confirm-popup__message">
          <MIcon v-if="icon" class="m-confirm-popup__icon" :name="icon" size="sm" />
          <slot>{{ message }}</slot>
        </div>
        <div class="m-confirm-popup__footer">
          <MButton :label="rejectText" size="small" @click="reject" />
          <MButton
            v-bind="acceptButtonProps"
            :label="acceptText"
            size="small"
            :loading="pending"
            @click="accept"
          />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

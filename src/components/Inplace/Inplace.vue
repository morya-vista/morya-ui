<script setup lang="ts">

import type { InplaceEmits, InplaceProps } from './types'
import { computed, nextTick, ref, useAttrs, watch } from 'vue'
import { useAnchoredOverlay } from '../../shared/useAnchoredOverlay'
import { useRootParts } from '../../shared/useComponentAttrs'
defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<InplaceProps>(), {
  modelValue: false,
  disabled: false,
  closeOnEsc: true,
  closeOnOutsideClick: false,
})
const emit = defineEmits<InplaceEmits>()
const attrs = useAttrs()
const { rootAttrs } = useRootParts(attrs, () => props.pt)


const root = ref<HTMLElement | null>(null)
const display = ref<HTMLElement | null>(null)

const rootClass = computed(() => [
  'm-inplace',
  {
    'm-inplace--active': props.modelValue,
    'm-inplace--disabled': props.disabled,
  },
])

function activate() {
  if (props.disabled || props.modelValue) return
  emit('update:modelValue', true)
}

function deactivate() {
  if (props.disabled || !props.modelValue) return
  emit('update:modelValue', false)
}

useAnchoredOverlay({
  open: () => props.modelValue,
  container: root,
  anchor: root,
  closeOnEscape: () => props.closeOnEsc,
  closeOnOutside: () => props.closeOnOutsideClick,
  dismissalBarrier: false,
  focusNeutral: true,
  onDismiss: (reason) => {
    deactivate()
    if (reason === 'escape') void nextTick(() => display.value?.focus({ preventScroll: true }))
  },
})

watch(
  () => props.modelValue,
  (open, previous) => {
    if (open === previous) return
    if (open) emit('open')
    else emit('close')
  },
)


defineExpose({ activate, deactivate })
</script>

<template>
  <div v-bind="rootAttrs" ref="root" :class="rootClass">
    <div
      v-if="!modelValue"
      ref="display"
      class="m-inplace__display"
      role="button"
      :tabindex="disabled ? -1 : 0"
      :aria-expanded="modelValue"
      :aria-disabled="disabled || undefined"
      @click="activate"
      @keydown.enter.prevent="activate"
      @keydown.space.prevent="activate"
    >
      <slot name="display" />
    </div>
    <div v-else class="m-inplace__content">
      <slot name="content" :close="deactivate" />
    </div>
  </div>
</template>

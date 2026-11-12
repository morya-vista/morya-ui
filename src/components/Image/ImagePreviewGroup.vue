<script setup lang="ts">
import type { ImagePreviewGroupProps } from './types'
import { computed, provide, ref, useAttrs } from 'vue'
import { useMLocale } from '../../locale'
import { useRootParts } from '../../shared/useComponentAttrs'
import { useModalOverlay } from '../../shared/useModalOverlay'
import MIcon from '../Icon/Icon.vue'
import { IMAGE_PREVIEW_GROUP_KEY } from './types'

defineOptions({ inheritAttrs: false })

const props = defineProps<ImagePreviewGroupProps>()
const attrs = useAttrs()
const { rootAttrs } = useRootParts(attrs, () => props.pt)
const locale = useMLocale()

let nextId = 0
const entries = ref<Array<{ id: number; src: string }>>([])
const previewOpen = ref(false)
const previewRef = ref<HTMLElement | null>(null)
const activeIndex = ref(0)

const images = computed(() => entries.value.map((e) => e.src))
const previewVisible = computed(() => previewOpen.value && images.value.length > 0)

function register(src: string): number {
  const id = nextId++
  entries.value = [...entries.value, { id, src }]
  return id
}

function unregister(id: number) {
  entries.value = entries.value.filter((e) => e.id !== id)
}

function openAt(id: number) {
  const index = entries.value.findIndex((e) => e.id === id)
  if (index < 0) return
  activeIndex.value = index
  previewOpen.value = true
}

function close() {
  previewOpen.value = false
}

function prev() {
  if (images.value.length === 0) return
  activeIndex.value = (activeIndex.value - 1 + images.value.length) % images.value.length
}

function next() {
  if (images.value.length === 0) return
  activeIndex.value = (activeIndex.value + 1) % images.value.length
}

function onPreviewKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    prev()
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    next()
  }
}

const { layerStyle } = useModalOverlay({
  open: previewVisible,
  container: previewRef,
  blockScroll: true,
  onEscape: close,
})

provide(IMAGE_PREVIEW_GROUP_KEY, {
  register,
  unregister,
  openAt,
  previewOpen,
  activeIndex,
  images,
})
</script>

<template>
  <div
    v-bind="rootAttrs"
    class="m-image-group"
  >
    <slot />
    <Teleport to="body">
      <div
        v-if="previewVisible"
        ref="previewRef"
        class="m-image-preview"
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        :aria-label="locale.previewFile"
        :style="layerStyle"
        @click.self="close"
        @keydown="onPreviewKeydown"
      >
        <button
          type="button"
          class="m-image-preview__close"
          :aria-label="locale.close"
          @click="close"
        >
          <MIcon
            name="close"
            size="md"
          />
        </button>
        <button
          v-if="images.length > 1"
          type="button"
          class="m-image-preview__nav m-image-preview__nav--prev"
          :aria-label="locale.prevImage"
          @click="prev"
        >
          <MIcon
            name="chevron-left"
            size="md"
          />
        </button>
        <img
          class="m-image-preview__img"
          :src="images[activeIndex]"
          alt=""
        >
        <button
          v-if="images.length > 1"
          type="button"
          class="m-image-preview__nav m-image-preview__nav--next"
          :aria-label="locale.nextImage"
          @click="next"
        >
          <MIcon
            name="chevron-right"
            size="md"
          />
        </button>
      </div>
    </Teleport>
  </div>
</template>

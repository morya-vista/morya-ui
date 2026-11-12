import type { Ref } from 'vue'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { M_CONFIG_KEY } from './config'
import { useAnchoredOverlay } from './useAnchoredOverlay'
import { useModalOverlay } from './useModalOverlay'

enableAutoUnmount(afterEach)

async function settle() {
  await nextTick()
  await nextTick()
}

function dispatchKeydown(key: string) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  document.dispatchEvent(event)
  return event
}

function dispatchOutside(target: Element) {
  target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }))
}

function mountAnchored({
  initialOpen = false,
  initialCloseOnEscape = true,
  initialCloseOnOutside = true,
  initialDismissalBarrier = true,
  dismissible = true,
  focusNeutral = false,
  name = 'anchored',
  zIndex = 1000,
} = {}) {
  const open = ref(initialOpen)
  const closeOnEscape = ref(initialCloseOnEscape)
  const closeOnOutside = ref(initialCloseOnOutside)
  const dismissalBarrier = ref(initialDismissalBarrier)
  const container: Ref<HTMLElement | null> = ref(null)
  const anchor: Ref<HTMLElement | null> = ref(null)
  const onDismiss = vi.fn((reason: 'escape' | 'outside') => {
    open.value = false
    return reason
  })

  const Host = defineComponent({
    setup() {
      const { layerStyle } = useAnchoredOverlay({
        open,
        container,
        anchor,
        closeOnEscape,
        closeOnOutside,
        dismissalBarrier,
        focusNeutral,
        onDismiss: dismissible ? onDismiss : undefined,
      })
      return () =>
        h('div', [
          h('button', {
            ref: (element) => {
              anchor.value = (element as HTMLElement | null) ?? null
            },
            'data-anchor': name,
            type: 'button',
          }),
          h(
            'section',
            {
              ref: (element) => {
                container.value = (element as HTMLElement | null) ?? null
              },
              'data-overlay': name,
              style: layerStyle.value,
              tabindex: -1,
            },
            [h('button', { type: 'button' }, `${name}-button`)],
          ),
        ])
    },
  })

  const wrapper = mount(Host, {
    attachTo: document.body,
    global: { provide: { [M_CONFIG_KEY as symbol]: { zIndex } } },
  })

  return {
    open,
    closeOnEscape,
    closeOnOutside,
    container,
    anchor,
    onDismiss,
    wrapper,
    zIndex: () => Number(container.value!.style.zIndex),
  }
}

function mountModal(initialOpen = false) {
  const open = ref(initialOpen)
  const container: Ref<HTMLElement | null> = ref(null)
  const onEscape = vi.fn(() => {
    open.value = false
  })
  const Host = defineComponent({
    setup() {
      useModalOverlay({ open, container, autoFocus: true, onEscape })
      return () =>
        h(
          'section',
          {
            ref: (element) => {
              container.value = (element as HTMLElement | null) ?? null
            },
            'data-overlay': 'modal',
            tabindex: -1,
          },
          [
            h('button', { type: 'button', 'data-focus': 'first' }, 'first'),
            h('button', { type: 'button', 'data-focus': 'last' }, 'last'),
          ],
        )
    },
  })
  const wrapper = mount(Host, { attachTo: document.body })
  return {
    open,
    container,
    onEscape,
    wrapper,
    first: () => container.value!.querySelector<HTMLElement>('[data-focus="first"]')!,
    last: () => container.value!.querySelector<HTMLElement>('[data-focus="last"]')!,
  }
}

async function setOpen(overlay: { open: Ref<boolean> }, open: boolean) {
  overlay.open.value = open
  await settle()
}

afterEach(() => {
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('useAnchoredOverlay', () => {
  it('assigns increasing layers from the configured base, including reopening', async () => {
    const bottom = mountAnchored({ name: 'bottom', zIndex: 5000 })
    const top = mountAnchored({ name: 'top', zIndex: 5000 })
    await setOpen(bottom, true)
    const bottomLayer = bottom.zIndex()
    expect(bottomLayer).toBeGreaterThan(5000)

    await setOpen(top, true)
    const firstTopLayer = top.zIndex()
    expect(firstTopLayer).toBeGreaterThan(bottomLayer)

    await setOpen(top, false)
    expect(top.zIndex()).toBe(firstTopLayer)
    await setOpen(top, true)
    expect(top.zIndex()).toBeGreaterThan(firstTopLayer)
  })

  it('handles Escape only at the top and treats closeOnEscape=false as a barrier', async () => {
    const bottom = mountAnchored({ name: 'bottom' })
    const top = mountAnchored({ name: 'top', initialCloseOnEscape: false })
    await setOpen(bottom, true)
    await setOpen(top, true)

    dispatchKeydown('Escape')
    expect(top.onDismiss).not.toHaveBeenCalled()
    expect(bottom.onDismiss).not.toHaveBeenCalled()

    top.closeOnEscape.value = true
    dispatchKeydown('Escape')
    expect(top.onDismiss).toHaveBeenCalledWith('escape')
    expect(bottom.onDismiss).not.toHaveBeenCalled()

    await settle()
    dispatchKeydown('Escape')
    expect(bottom.onDismiss).toHaveBeenCalledWith('escape')
  })

  it('dismisses only layers above the clicked lower layer', async () => {
    const bottom = mountAnchored({ name: 'bottom' })
    const middle = mountAnchored({ name: 'middle' })
    const top = mountAnchored({ name: 'top' })
    await setOpen(bottom, true)
    await setOpen(middle, true)
    await setOpen(top, true)

    dispatchOutside(bottom.container.value!)
    expect(top.onDismiss).toHaveBeenCalledWith('outside')
    expect(middle.onDismiss).toHaveBeenCalledWith('outside')
    expect(bottom.onDismiss).not.toHaveBeenCalled()
  })

  it('passes Escape through a non-barrier layer when its own Escape is disabled', async () => {
    const bottom = mountAnchored({ name: 'bottom' })
    const inline = mountAnchored({
      name: 'inline',
      initialCloseOnEscape: false,
      initialDismissalBarrier: false,
    })
    await setOpen(bottom, true)
    await setOpen(inline, true)

    dispatchKeydown('Escape')
    expect(inline.onDismiss).not.toHaveBeenCalled()
    expect(bottom.onDismiss).toHaveBeenCalledWith('escape')
  })

  it('dismisses the complete branch when the pointer is outside every layer', async () => {
    const bottom = mountAnchored({ name: 'bottom' })
    const top = mountAnchored({ name: 'top' })
    await setOpen(bottom, true)
    await setOpen(top, true)
    const outside = document.createElement('button')
    document.body.appendChild(outside)

    dispatchOutside(outside)
    expect(top.onDismiss).toHaveBeenCalledWith('outside')
    expect(bottom.onDismiss).toHaveBeenCalledWith('outside')
  })

  it('treats closeOnOutside=false as a barrier for lower layers', async () => {
    const bottom = mountAnchored({ name: 'bottom' })
    const top = mountAnchored({ name: 'top', initialCloseOnOutside: false })
    await setOpen(bottom, true)
    await setOpen(top, true)
    const outside = document.createElement('button')
    document.body.appendChild(outside)

    dispatchOutside(outside)
    expect(top.onDismiss).not.toHaveBeenCalled()
    expect(bottom.onDismiss).not.toHaveBeenCalled()

    top.closeOnOutside.value = true
    dispatchOutside(outside)
    expect(top.onDismiss).toHaveBeenCalledWith('outside')
    expect(bottom.onDismiss).toHaveBeenCalledWith('outside')
  })

  it('passes outside pointerdown through a non-barrier layer when its own outside dismissal is disabled', async () => {
    const bottom = mountAnchored({ name: 'bottom' })
    const inline = mountAnchored({
      name: 'inline',
      initialCloseOnOutside: false,
      initialDismissalBarrier: false,
    })
    await setOpen(bottom, true)
    await setOpen(inline, true)
    const outside = document.createElement('button')
    document.body.appendChild(outside)

    dispatchOutside(outside)
    expect(inline.onDismiss).not.toHaveBeenCalled()
    expect(bottom.onDismiss).toHaveBeenCalledWith('outside')
  })

  it('keeps focus-neutral layers out of modal Escape and Tab handling', async () => {
    const modal = mountModal()
    const tooltip = mountAnchored({ name: 'tooltip', dismissible: false, focusNeutral: true })
    await setOpen(modal, true)
    await setOpen(tooltip, true)
    modal.last().focus()

    dispatchKeydown('Tab')
    expect(document.activeElement).toBe(modal.first())
    dispatchKeydown('Escape')
    expect(modal.onEscape).toHaveBeenCalledTimes(1)
  })

  it('closes an anchored layer before its owning modal', async () => {
    const modal = mountModal()
    const anchored = mountAnchored()
    await setOpen(modal, true)
    await setOpen(anchored, true)

    dispatchKeydown('Escape')
    expect(anchored.onDismiss).toHaveBeenCalledWith('escape')
    expect(modal.onEscape).not.toHaveBeenCalled()

    await settle()
    dispatchKeydown('Escape')
    expect(modal.onEscape).toHaveBeenCalledTimes(1)
  })

  it('unregisters on close and unmount', async () => {
    const bottom = mountAnchored({ name: 'bottom' })
    const top = mountAnchored({ name: 'top' })
    await setOpen(bottom, true)
    await setOpen(top, true)

    top.wrapper.unmount()
    dispatchKeydown('Escape')
    expect(bottom.onDismiss).toHaveBeenCalledWith('escape')
    await settle()

    bottom.wrapper.unmount()
    dispatchKeydown('Escape')
    expect(bottom.onDismiss).toHaveBeenCalledTimes(1)
  })
})

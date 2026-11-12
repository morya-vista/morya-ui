import type { Ref } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useModalOverlay } from './useModalOverlay'

const mountedWrappers: Array<{ unmount: () => void }> = []

async function settle() {
  await nextTick()
  await nextTick()
}

function dispatchKeydown(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  document.dispatchEvent(event)
  return event
}

function mountOverlay({
  initialOpen = false,
  initialBlockScroll = false,
  initialCloseOnEsc = true,
  autoFocus = false,
  name = 'overlay',
} = {}) {
  const open = ref(initialOpen)
  const blockScroll = ref(initialBlockScroll)
  const closeOnEsc = ref(initialCloseOnEsc)
  const container: Ref<HTMLElement | null> = ref(null)
  const onEscape = vi.fn()
  const onOpen = vi.fn()
  const onClose = vi.fn()

  const Host = defineComponent({
    setup() {
      useModalOverlay({
        open,
        container,
        blockScroll,
        closeOnEsc,
        autoFocus,
        onEscape,
        onOpen,
        onClose,
      })
      return () =>
        h(
          'section',
          {
            ref: (element) => {
              container.value = (element as HTMLElement | null) ?? null
            },
            'data-overlay': name,
            tabindex: -1,
          },
          [
            h('button', { type: 'button', 'data-focus': 'first' }, `${name}-first`),
            h('button', { type: 'button', 'data-focus': 'last' }, `${name}-last`),
          ],
        )
    },
  })

  const wrapper = mount(Host, { attachTo: document.body })
  mountedWrappers.push(wrapper)

  return {
    open,
    blockScroll,
    closeOnEsc,
    container,
    onEscape,
    onOpen,
    onClose,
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
  for (const wrapper of mountedWrappers.reverse()) wrapper.unmount()
  mountedWrappers.length = 0
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('useModalOverlay', () => {
  it('locks scroll, handles Esc, and restores focus on close', async () => {
    document.body.style.overflow = 'scroll'
    const previous = document.createElement('button')
    document.body.appendChild(previous)
    previous.focus()

    const overlay = mountOverlay({ initialBlockScroll: true, autoFocus: true })
    await setOpen(overlay, true)

    expect(document.body.style.overflow).toBe('hidden')
    expect(document.activeElement).toBe(overlay.first())
    expect(overlay.onOpen).toHaveBeenCalledTimes(1)

    dispatchKeydown('Escape')
    expect(overlay.onEscape).toHaveBeenCalledTimes(1)

    await setOpen(overlay, false)
    expect(document.activeElement).toBe(previous)
    expect(document.body.style.overflow).toBe('scroll')
    expect(overlay.onClose).toHaveBeenCalledTimes(1)
  })

  it('handles Escape only at the top and then reveals the next overlay', async () => {
    const bottom = mountOverlay({ name: 'bottom' })
    const top = mountOverlay({ name: 'top' })
    await setOpen(bottom, true)
    await setOpen(top, true)

    dispatchKeydown('Escape')
    expect(top.onEscape).toHaveBeenCalledTimes(1)
    expect(bottom.onEscape).not.toHaveBeenCalled()

    await setOpen(top, false)
    dispatchKeydown('Escape')
    expect(bottom.onEscape).toHaveBeenCalledTimes(1)
  })

  it('does not let Escape pass through a top overlay with closeOnEsc disabled', async () => {
    const bottom = mountOverlay({ name: 'bottom' })
    const top = mountOverlay({ name: 'top', initialCloseOnEsc: false })
    await setOpen(bottom, true)
    await setOpen(top, true)

    dispatchKeydown('Escape')
    expect(top.onEscape).not.toHaveBeenCalled()
    expect(bottom.onEscape).not.toHaveBeenCalled()

    top.closeOnEsc.value = true
    dispatchKeydown('Escape')
    expect(top.onEscape).toHaveBeenCalledTimes(1)
    expect(bottom.onEscape).not.toHaveBeenCalled()
  })

  it('keeps the original body overflow until every scroll lock is released', async () => {
    document.body.style.overflow = 'scroll'
    const bottom = mountOverlay({ name: 'bottom', initialBlockScroll: true })
    const top = mountOverlay({ name: 'top', initialBlockScroll: true })
    await setOpen(bottom, true)
    await setOpen(top, true)

    await setOpen(top, false)
    expect(document.body.style.overflow).toBe('hidden')
    await setOpen(bottom, false)
    expect(document.body.style.overflow).toBe('scroll')
  })

  it('supports dynamic scroll locking and releases only locks actually acquired', async () => {
    document.body.style.overflow = 'scroll'
    const overlay = mountOverlay({ initialBlockScroll: true })
    await setOpen(overlay, true)
    expect(document.body.style.overflow).toBe('hidden')

    overlay.blockScroll.value = false
    await nextTick()
    expect(document.body.style.overflow).toBe('scroll')

    overlay.blockScroll.value = true
    await nextTick()
    expect(document.body.style.overflow).toBe('hidden')

    await setOpen(overlay, false)
    expect(document.body.style.overflow).toBe('scroll')

    await setOpen(overlay, true)
    overlay.blockScroll.value = false
    await nextTick()
    expect(document.body.style.overflow).toBe('scroll')

    overlay.blockScroll.value = true
    await nextTick()
    expect(document.body.style.overflow).toBe('hidden')
    await setOpen(overlay, false)
    expect(document.body.style.overflow).toBe('scroll')
  })

  it('does not unlock early when overlays unmount out of order', async () => {
    document.body.style.overflow = 'scroll'
    const bottom = mountOverlay({ name: 'bottom', initialBlockScroll: true })
    const top = mountOverlay({ name: 'top', initialBlockScroll: true })
    await setOpen(bottom, true)
    await setOpen(top, true)
    top.first().focus()

    bottom.wrapper.unmount()
    expect(document.body.style.overflow).toBe('hidden')
    expect(document.activeElement).toBe(top.first())

    top.wrapper.unmount()
    expect(document.body.style.overflow).toBe('scroll')
  })

  it('traps Tab only inside the top overlay', async () => {
    const bottom = mountOverlay({ name: 'bottom' })
    const top = mountOverlay({ name: 'top' })
    await setOpen(bottom, true)
    await setOpen(top, true)

    bottom.last().focus()
    dispatchKeydown('Tab')
    expect(document.activeElement).toBe(top.first())

    top.last().focus()
    dispatchKeydown('Tab')
    expect(document.activeElement).toBe(top.first())

    top.first().focus()
    dispatchKeydown('Tab', { shiftKey: true })
    expect(document.activeElement).toBe(top.last())
  })

  it('does not restore focus when a non-top overlay closes', async () => {
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    outside.focus()
    const bottom = mountOverlay({ name: 'bottom' })
    const top = mountOverlay({ name: 'top' })
    await setOpen(bottom, true)
    await setOpen(top, true)
    top.first().focus()

    await setOpen(bottom, false)
    expect(document.activeElement).toBe(top.first())
  })

  it('keeps focus inside the revealed overlay instead of restoring focus behind it', async () => {
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    outside.focus()
    const bottom = mountOverlay({ name: 'bottom' })
    const top = mountOverlay({ name: 'top' })
    await setOpen(bottom, true)
    await setOpen(top, true)

    await setOpen(top, false)
    expect(document.activeElement).toBe(bottom.first())

    bottom.first().focus()
    await setOpen(top, true)
    await setOpen(top, false)
    expect(document.activeElement).toBe(bottom.first())
  })

  it('runs lifecycle callbacks once per activation, including unmount', async () => {
    const neverOpened = mountOverlay()
    neverOpened.wrapper.unmount()
    expect(neverOpened.onOpen).not.toHaveBeenCalled()
    expect(neverOpened.onClose).not.toHaveBeenCalled()

    const overlay = mountOverlay()
    await setOpen(overlay, true)
    await setOpen(overlay, true)
    expect(overlay.onOpen).toHaveBeenCalledTimes(1)

    await setOpen(overlay, false)
    await setOpen(overlay, false)
    expect(overlay.onClose).toHaveBeenCalledTimes(1)

    await setOpen(overlay, true)
    overlay.wrapper.unmount()
    expect(overlay.onOpen).toHaveBeenCalledTimes(2)
    expect(overlay.onClose).toHaveBeenCalledTimes(2)
  })
})

import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import MTour from './Tour.vue'

enableAutoUnmount(afterEach)

describe('muTour', () => {
  it('renders panel when open with step copy', async () => {
    const target = document.createElement('button')
    target.textContent = 'Target'
    document.body.appendChild(target)

    const wrapper = mount(MTour, {
      props: {
        open: true,
        steps: [
          { title: 'Welcome', description: 'Step one', target: () => target },
          { title: 'Done', description: 'Step two' },
        ],
        current: 0,
      },
      attachTo: document.body,
    })

    await nextTick()
    expect(document.body.querySelector('.m-tour__title')?.textContent).toBe('Welcome')
    expect(document.body.querySelector('.m-tour__description')?.textContent).toBe('Step one')
    wrapper.unmount()
    target.remove()
  })

  it('emits update:open when closed', async () => {
    const wrapper = mount(MTour, {
      props: {
        open: true,
        steps: [{ title: 'Only' }],
      },
      attachTo: document.body,
    })
    await nextTick()
    await document.body.querySelector<HTMLButtonElement>('.m-tour__close')?.click()
    expect(wrapper.emitted('update:open')?.[0]).toEqual([false])
    wrapper.unmount()
  })

  it('closes on Escape and navigates with arrow keys', async () => {
    const wrapper = mount(MTour, {
      props: {
        open: true,
        current: 1,
        'onUpdate:current': (v: number) => wrapper.setProps({ current: v }),
        'onUpdate:open': (v: boolean) => wrapper.setProps({ open: v }),
        steps: [
          { title: 'One' },
          { title: 'Two' },
          { title: 'Three' },
        ],
      },
      attachTo: document.body,
    })
    await nextTick()
    const panel = document.body.querySelector<HTMLElement>('.m-tour__panel')!
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    await nextTick()
    expect(wrapper.emitted('update:current')?.at(-1)).toEqual([0])
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await nextTick()
    expect(wrapper.emitted('update:current')?.at(-1)).toEqual([1])
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
    wrapper.unmount()
  })

  it('moves focus into the panel and restores it after Escape', async () => {
    const trigger = document.createElement('button')
    trigger.textContent = 'Open tour'
    document.body.appendChild(trigger)
    trigger.focus()

    const wrapper = mount(MTour, {
      props: {
        open: false,
        steps: [{ title: 'Only' }],
        'onUpdate:open': (value: boolean) => wrapper.setProps({ open: value }),
      },
      attachTo: document.body,
    })

    await wrapper.setProps({ open: true })
    await nextTick()
    const close = document.body.querySelector<HTMLButtonElement>('.m-tour__close')
    expect(document.activeElement).toBe(close)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    expect(wrapper.props('open')).toBe(false)
    expect(document.activeElement).toBe(trigger)
    wrapper.unmount()
    trigger.remove()
  })

  it('advances current on next', async () => {
    const wrapper = mount(MTour, {
      props: {
        open: true,
        current: 0,
        'onUpdate:current': (v: number) => wrapper.setProps({ current: v }),
        steps: [
          { title: 'One', description: 'A' },
          { title: 'Two', description: 'B' },
        ],
      },
      attachTo: document.body,
    })
    await nextTick()
    const actions = document.body.querySelectorAll<HTMLButtonElement>('.m-tour__actions button')
    await actions[actions.length - 1]?.click()
    await nextTick()
    expect(wrapper.props('current')).toBe(1)
    wrapper.unmount()
  })
})

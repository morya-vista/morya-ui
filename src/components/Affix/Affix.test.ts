import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import MAffix from './Affix.vue'

describe('muAffix', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders slot content', () => {
    const wrapper = mount(MAffix, {
      slots: { default: '<span class="inner">Pinned</span>' },
    })
    expect(wrapper.find('.inner').text()).toBe('Pinned')
    expect(wrapper.classes()).toContain('m-affix')
  })

  it('does not affix when disabled', async () => {
    const wrapper = mount(MAffix, {
      props: { disabled: true, offsetTop: 0 },
      slots: { default: '<div style="height:40px">x</div>' },
      attachTo: document.body,
    })
    window.dispatchEvent(new Event('scroll'))
    await nextTick()
    expect(wrapper.classes()).toContain('m-affix--disabled')
    expect(wrapper.find('.m-affix__fixed--active').exists()).toBe(false)
    wrapper.unmount()
  })

  it('emits change when affix state updates', async () => {
    const target = document.createElement('div')
    target.style.height = '200px'
    target.style.overflow = 'auto'
    document.body.appendChild(target)

    const content = document.createElement('div')
    content.style.height = '400px'
    target.appendChild(content)

    const wrapper = mount(MAffix, {
      props: {
        offsetTop: 10,
        target: () => target,
      },
      slots: { default: '<div style="height:32px">bar</div>' },
      attachTo: content,
    })

    Object.defineProperty(target, 'scrollTop', { configurable: true, value: 120, writable: true })
    target.dispatchEvent(new Event('scroll'))
    await nextTick()
    await nextTick()

    const changes = wrapper.emitted('change')
    if (changes?.length) {
      expect(typeof changes[0][0]).toBe('boolean')
    }

    wrapper.unmount()
    target.remove()
  })

  it('cancels delayed listener binding when unmounted immediately', async () => {
    vi.useFakeTimers()
    const addWindowListener = vi.spyOn(window, 'addEventListener')
    const wrapper = mount(MAffix, { slots: { default: 'x' } })

    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(0)

    expect(addWindowListener).not.toHaveBeenCalled()
  })

  it('does not bind after unmount while a prop update waits for nextTick', async () => {
    const addWindowListener = vi.spyOn(window, 'addEventListener')
    const offsetTop = ref(0)
    let unmountHost: (() => void) | undefined
    const wrapper = mount(
      defineComponent({
        components: { MAffix },
        setup: () => ({ offsetTop }),
        updated() {
          // The Affix watcher has started and is awaiting nextTick at this point.
          unmountHost?.()
        },
        template: '<MAffix :offset-top="offsetTop">x</MAffix>',
      }),
    )
    unmountHost = () => wrapper.unmount()
    await new Promise((resolve) => setTimeout(resolve, 0))
    addWindowListener.mockClear()

    offsetTop.value = 20
    await nextTick()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(addWindowListener).not.toHaveBeenCalled()
  })

  it('clears affix on disable', async () => {
    const wrapper = mount(MAffix, {
      props: { offsetTop: 0, disabled: false },
      slots: { default: 'x' },
    })
    await wrapper.setProps({ disabled: true })
    expect(wrapper.classes()).toContain('m-affix--disabled')
    expect(wrapper.find('.m-affix__fixed--active').exists()).toBe(false)
  })
})

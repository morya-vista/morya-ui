import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import MDialog from '../Dialog/Dialog.vue'
import MInplace from './Inplace.vue'

enableAutoUnmount(afterEach)

describe('muInplace', () => {
  it('switches from display to content on activate', async () => {
    const wrapper = mount(MInplace, {
      props: { modelValue: false },
      slots: {
        display: '<span>Edit me</span>',
        content: '<input class="editor" />',
      },
    })
    expect(wrapper.text()).toContain('Edit me')
    await wrapper.find('.m-inplace__display').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[true]])
  })

  it('shows content when active', () => {
    const wrapper = mount(MInplace, {
      props: { modelValue: true },
      slots: {
        display: 'Display',
        content: '<span class="active-content">Editing</span>',
      },
    })
    expect(wrapper.find('.active-content').exists()).toBe(true)
    expect(wrapper.find('.m-inplace__display').exists()).toBe(false)
  })

  it('exposes aria-expanded and aria-disabled on the display trigger', () => {
    const wrapper = mount(MInplace, {
      props: { modelValue: false, disabled: true },
      slots: { display: 'Display', content: 'Content' },
    })
    const display = wrapper.find('.m-inplace__display')
    expect(display.attributes('aria-expanded')).toBe('false')
    expect(display.attributes('aria-disabled')).toBe('true')
    expect(display.attributes('tabindex')).toBe('-1')
  })

  it('emits open and close on transitions', async () => {
    const wrapper = mount(MInplace, {
      props: { modelValue: false },
      slots: { display: 'Display', content: 'Content' },
    })
    await wrapper.setProps({ modelValue: true })
    expect(wrapper.emitted('open')).toHaveLength(1)
    await wrapper.setProps({ modelValue: false })
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('closes on Escape when closeOnEsc is enabled', async () => {
    const wrapper = mount(MInplace, {
      props: { modelValue: true },
      slots: { display: 'Display', content: 'Content' },
      attachTo: document.body,
    })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false])
    wrapper.unmount()
  })

  it('ignores Escape when closeOnEsc is false', () => {
    const wrapper = mount(MInplace, {
      props: { modelValue: true, closeOnEsc: false },
      slots: { display: 'Display', content: 'Content' },
      attachTo: document.body,
    })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    wrapper.unmount()
  })

  it('closes on outside pointerdown only when closeOnOutsideClick is true', async () => {
    const wrapper = mount(MInplace, {
      props: { modelValue: true, closeOnOutsideClick: true },
      slots: { display: 'Display', content: 'Content' },
      attachTo: document.body,
    })
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }))
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false])
  })

  it('does not block an owning dialog when inline Escape dismissal is disabled', async () => {
    const dialogOpen = ref(true)
    const editing = ref(true)
    mount(
      defineComponent({
        components: { MDialog, MInplace },
        setup: () => ({ dialogOpen, editing }),
        template: `
          <MDialog v-model="dialogOpen">
            <MInplace v-model="editing" :close-on-esc="false">
              <template #display>Display</template>
              <template #content><input class="editor"></template>
            </MInplace>
          </MDialog>
        `,
      }),
      { attachTo: document.body },
    )
    await nextTick()

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await nextTick()
    expect(dialogOpen.value).toBe(false)
    expect(editing.value).toBe(true)
  })
})

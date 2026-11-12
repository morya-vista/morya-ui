import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import MAutoComplete from './AutoComplete.vue'

enableAutoUnmount(afterEach)

describe('muAutoComplete', () => {
  it('emits complete and update on input', async () => {
    const wrapper = mount(MAutoComplete, {
      props: { modelValue: '', suggestions: ['Apple', 'Apricot', 'Banana'] },
      attachTo: document.body,
    })
    await wrapper.find('.m-auto-complete__input').setValue('Ap')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['Ap'])
    expect(wrapper.emitted('complete')?.at(-1)).toEqual(['Ap'])
    await nextTick()
    const items = document.body.querySelectorAll('.m-auto-complete__item')
    expect(items.length).toBeGreaterThan(0)
    items[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatch(/^Ap/)
    wrapper.unmount()
  })

  it('shows dropdown suggestions when toggled', async () => {
    const wrapper = mount(MAutoComplete, {
      props: { dropdown: true, suggestions: ['One', 'Two'], modelValue: '', teleport: false },
    })
    await wrapper.find('.m-auto-complete__dropdown').trigger('click')
    expect(wrapper.findAll('.m-auto-complete__item')).toHaveLength(2)
  })

  it('teleports the panel to body by default', async () => {
    const wrapper = mount(MAutoComplete, {
      props: { suggestions: ['One', 'Two'], modelValue: '' },
      attachTo: document.body,
    })
    await wrapper.find('.m-auto-complete__input').trigger('focus')
    await nextTick()
    expect(document.body.querySelector('.m-auto-complete__panel--teleported')).toBeTruthy()
    wrapper.unmount()
  })

  it('selects option objects and can clear', async () => {
    const wrapper = mount(MAutoComplete, {
      props: {
        suggestions: [{ label: 'Apple', value: 'apple' }],
        modelValue: 'ap',
        clearable: true,
        teleport: false,
      },
    })
    await wrapper.find('.m-auto-complete__input').trigger('focus')
    await nextTick()
    await wrapper.get('.m-auto-complete__item').trigger('mousedown')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['apple'])
    await wrapper.setProps({ modelValue: 'apple' })
    await wrapper.get('.m-auto-complete__clear').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([''])
    expect(wrapper.emitted('clear')).toHaveLength(1)
  })

  it('renders item and empty slots', async () => {
    const wrapper = mount(MAutoComplete, {
      props: { suggestions: [{ label: 'Apple', value: 'apple' }], modelValue: '', teleport: false },
      slots: {
        item: `<template #default="{ option }"><span class="custom-item">{{ option.label }}!</span></template>`,
        empty: `<template #default><span class="custom-empty">Nothing here</span></template>`,
      },
    })
    await wrapper.find('.m-auto-complete__input').trigger('focus')
    await nextTick()
    expect(wrapper.find('.custom-item').text()).toBe('Apple!')

    await wrapper.setProps({ modelValue: 'nomatch' })
    await nextTick()
    expect(wrapper.find('.custom-empty').text()).toBe('Nothing here')
  })

  it('closes on Escape and outside pointerdown', async () => {
    const wrapper = mount(MAutoComplete, {
      props: { suggestions: ['One', 'Two'], modelValue: '', teleport: false },
      attachTo: document.body,
    })
    const input = wrapper.get('.m-auto-complete__input')
    ;(input.element as HTMLInputElement).focus()
    await input.trigger('focus')
    await nextTick()
    expect(wrapper.find('.m-auto-complete__panel').exists()).toBe(true)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    expect(wrapper.find('.m-auto-complete__panel').exists()).toBe(false)
    expect(document.activeElement).toBe(input.element)

    await input.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(wrapper.find('.m-auto-complete__panel').exists()).toBe(true)
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }))
    await nextTick()
    expect(wrapper.find('.m-auto-complete__panel').exists()).toBe(false)
  })
})

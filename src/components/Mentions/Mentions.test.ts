import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import MMentions from './Mentions.vue'
import { filterMentionOptions, getActiveMention, normalizeMentionOption } from './mentionUtils'

enableAutoUnmount(afterEach)

const users = ['afc163', 'benjyew', 'zombieJ', 'yesmeck']

describe('mentionUtils', () => {
  it('detects active mention after prefix', () => {
    const text = 'hello @af world'
    expect(getActiveMention(text, 9, ['@'], ' ')).toEqual({
      prefix: '@',
      query: 'af',
      start: 6,
    })
  })

  it('filters options by query', () => {
    const options = users.map((value) => normalizeMentionOption(value))
    expect(filterMentionOptions(options, 'af').map((o) => o.value)).toEqual(['afc163'])
  })
})

describe('muMentions', () => {
  it('opens suggestions and inserts mention on click', async () => {
    const wrapper = mount(MMentions, {
      props: { modelValue: 'Hi @af', options: users },
      attachTo: document.body,
    })
    const textarea = wrapper.get('textarea')
    textarea.element.setSelectionRange(6, 6)
    await textarea.trigger('input')
    await textarea.trigger('keyup')
    expect(wrapper.find('.m-mentions__dropdown').exists()).toBe(true)
    await wrapper.find('.m-mentions__option').trigger('mousedown')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['Hi @afc163 '])
    expect(wrapper.emitted('select')?.at(-1)?.[0]).toEqual({ value: 'afc163', label: 'afc163' })
    wrapper.unmount()
  })

  it('supports clearable and loading panel', async () => {
    const clearable = mount(MMentions, {
      props: { modelValue: 'Hi', options: users, clearable: true },
    })
    await clearable.get('.m-mentions__clear').trigger('click')
    expect(clearable.emitted('update:modelValue')).toEqual([['']])

    const loading = mount(MMentions, {
      props: { modelValue: 'Hi @', options: [], loading: true },
      attachTo: document.body,
    })
    const textarea = loading.get('textarea')
    textarea.element.setSelectionRange(4, 4)
    await textarea.trigger('input')
    await textarea.trigger('keyup')
    expect(loading.find('.m-mentions__dropdown--loading').exists()).toBe(true)
    loading.unmount()
  })

  it('closes suggestions on Escape and outside pointerdown', async () => {
    const wrapper = mount(MMentions, {
      props: { modelValue: 'Hi @af', options: users },
      attachTo: document.body,
    })
    const textarea = wrapper.get('textarea')
    textarea.element.setSelectionRange(6, 6)
    await textarea.trigger('input')
    await textarea.trigger('keyup')
    expect(wrapper.find('.m-mentions__dropdown').exists()).toBe(true)

    await textarea.trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(wrapper.find('.m-mentions__dropdown').exists()).toBe(false)
    expect(document.activeElement).toBe(textarea.element)

    await textarea.trigger('input')
    await nextTick()
    expect(wrapper.find('.m-mentions__dropdown').exists()).toBe(true)
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }))
    await nextTick()
    expect(wrapper.find('.m-mentions__dropdown').exists()).toBe(false)
  })

  it('closes the loading panel on Escape', async () => {
    const wrapper = mount(MMentions, {
      props: { modelValue: 'Hi @', options: [], loading: true },
      attachTo: document.body,
    })
    const textarea = wrapper.get('textarea')
    textarea.element.setSelectionRange(4, 4)
    await textarea.trigger('input')
    await textarea.trigger('keyup')
    expect(wrapper.find('.m-mentions__dropdown--loading').exists()).toBe(true)

    await textarea.trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(wrapper.find('.m-mentions__dropdown--loading').exists()).toBe(false)
  })

  it('maps status classes', () => {
    const wrapper = mount(MMentions, {
      props: { options: users, status: 'warning' },
    })
    expect(wrapper.classes()).toContain('m-mentions--warning')
  })
})

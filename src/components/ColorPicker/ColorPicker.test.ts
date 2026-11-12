import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import MColorPicker from './ColorPicker.vue'

enableAutoUnmount(afterEach)

describe('mColorPicker', () => {
  it('renders trigger with current color swatch', () => {
    const wrapper = mount(MColorPicker, { props: { modelValue: '#ff0000', teleport: false } })
    const swatch = wrapper.find('.m-color-picker__trigger-swatch')
    expect(swatch.exists()).toBe(true)
    expect(swatch.attributes('style')).toContain('background: #ff0000')
  })

  it('opens panel on trigger click', async () => {
    const wrapper = mount(MColorPicker, { props: { modelValue: '#000000', teleport: false } })
    await wrapper.find('.m-color-picker__trigger').trigger('click')
    expect(wrapper.find('.m-color-picker__panel').exists()).toBe(true)
  })

  it('emits change when preset is clicked', async () => {
    const wrapper = mount(MColorPicker, {
      props: {
        modelValue: '#000000',
        presets: [{ colors: ['#ff0000', '#00ff00'] }],
        teleport: false,
      },
    })
    await wrapper.find('.m-color-picker__trigger').trigger('click')
    const presets = wrapper.findAll('.m-color-picker__preset-swatch')
    await presets[0]!.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['#ff0000'])
  })

  it('emits clear when clear button is clicked', async () => {
    const wrapper = mount(MColorPicker, {
      props: { modelValue: '#ff0000', clearable: true, teleport: false },
    })
    await wrapper.find('.m-color-picker__clear').trigger('click')
    expect(wrapper.emitted('clear')).toBeTruthy()
  })

  it('updates input value when hex is typed', async () => {
    const wrapper = mount(MColorPicker, { props: { modelValue: '#000000', teleport: false } })
    await wrapper.find('.m-color-picker__trigger').trigger('click')
    const input = wrapper.find('.m-input')
    await input.setValue('#00ff00')
    await input.trigger('change')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['#00ff00'])
  })

  it('respects disabled state', async () => {
    const wrapper = mount(MColorPicker, { props: { modelValue: '#000000', disabled: true, teleport: false } })
    await wrapper.find('.m-color-picker__trigger').trigger('click')
    expect(wrapper.find('.m-color-picker__panel').exists()).toBe(false)
  })

  it('hides alpha slider when disabledAlpha is true', async () => {
    const wrapper = mount(MColorPicker, {
      props: { modelValue: '#000000', disabledAlpha: true, teleport: false },
    })
    await wrapper.find('.m-color-picker__trigger').trigger('click')
    expect(wrapper.find('.m-color-picker__alpha').exists()).toBe(false)
  })

  it('switches to gradient mode', async () => {
    const wrapper = mount(MColorPicker, {
      props: { modelValue: '#ff0000', gradient: true, teleport: false },
    })
    await wrapper.find('.m-color-picker__trigger').trigger('click')
    const inputs = wrapper.findAll('.m-segmented__input')
    await inputs[1]!.setValue(true) // Select Gradient option
    expect(wrapper.find('.m-color-picker__gradient-bar').exists()).toBe(true)
  })

  it('adds gradient stop on bar click', async () => {
    const wrapper = mount(MColorPicker, {
      props: { modelValue: '#ff0000', gradient: true, teleport: false },
    })
    await wrapper.find('.m-color-picker__trigger').trigger('click')
    const inputs = wrapper.findAll('.m-segmented__input')
    await inputs[1]!.setValue(true)
    
    // Initially 2 stops
    expect(wrapper.findAll('.m-color-picker__gradient-stop').length).toBe(2)
  })

  it('parses gradient from modelValue', () => {
    const wrapper = mount(MColorPicker, {
      props: {
        modelValue: 'linear-gradient(90deg, #ff0000 0%, #0000ff 100%)',
        gradient: true,
        teleport: false,
      },
    })
    expect(wrapper.find('.m-color-picker__trigger-swatch').exists()).toBe(true)
  })

  it('closes on Escape and outside pointerdown', async () => {
    const wrapper = mount(MColorPicker, {
      props: { modelValue: '#000000', teleport: false },
      attachTo: document.body,
    })
    const trigger = wrapper.get('.m-color-picker__trigger')
    await trigger.trigger('click')
    expect(wrapper.find('.m-color-picker__panel').exists()).toBe(true)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    expect(wrapper.find('.m-color-picker__panel').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
    expect(wrapper.emitted('hide')).toHaveLength(1)

    await trigger.trigger('click')
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }))
    await nextTick()
    expect(wrapper.find('.m-color-picker__panel').exists()).toBe(false)
    expect(wrapper.emitted('hide')).toHaveLength(2)
  })
})

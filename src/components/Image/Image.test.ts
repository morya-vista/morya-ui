import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import MImage from './Image.vue'
import MImagePreviewGroup from './ImagePreviewGroup.vue'

enableAutoUnmount(afterEach)

describe('muImage', () => {
  it('renders img with src and alt', () => {
    const wrapper = mount(MImage, {
      props: { src: '/a.png', alt: 'Photo', preview: false },
    })
    const img = wrapper.get('img')
    expect(img.attributes('src')).toBe('/a.png')
    expect(img.attributes('alt')).toBe('Photo')
    expect(wrapper.find('.m-image__trigger').exists()).toBe(false)
  })

  it('opens local preview on click and closes on Escape', async () => {
    const wrapper = mount(MImage, {
      props: { src: '/a.png', alt: 'Photo' },
      attachTo: document.body,
    })
    const trigger = wrapper.get<HTMLButtonElement>('.m-image__trigger')
    trigger.element.focus()
    await trigger.trigger('click')
    await nextTick()
    expect(wrapper.emitted('click-preview')).toHaveLength(1)
    const close = document.querySelector<HTMLButtonElement>('.m-image-preview__close')
    expect(close).toBeTruthy()
    expect(document.activeElement).toBe(close)
    expect(document.body.style.overflow).toBe('hidden')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(document.querySelector('.m-image-preview')).toBeFalsy()
    expect(document.body.style.overflow).toBe('')
    expect(document.activeElement).toBe(trigger.element)
    wrapper.unmount()
  })

  it('preview=false does not open overlay', async () => {
    const wrapper = mount(MImage, {
      props: { src: '/a.png', preview: false },
      attachTo: document.body,
    })
    await wrapper.get('img').trigger('click')
    expect(document.querySelector('.m-image-preview')).toBeFalsy()
    wrapper.unmount()
  })
})

describe('muImagePreviewGroup', () => {
  it('supports keyboard navigation, traps focus and restores focus on close', async () => {
    const wrapper = mount(
      {
        components: { MImagePreviewGroup, MImage },
        template: `
          <MImagePreviewGroup>
            <MImage src="/a.png" />
            <MImage src="/b.png" />
          </MImagePreviewGroup>
        `,
      },
      { attachTo: document.body },
    )
    await nextTick()
    const triggers = wrapper.findAll('.m-image__trigger')
    const trigger = triggers[1]!.element as HTMLButtonElement
    trigger.focus()
    await triggers[1]!.trigger('click')
    await nextTick()

    const preview = document.querySelector<HTMLElement>('.m-image-preview')!
    const image = preview.querySelector<HTMLImageElement>('.m-image-preview__img')!
    const close = preview.querySelector<HTMLButtonElement>('.m-image-preview__close')!
    const nextButton = preview.querySelector<HTMLButtonElement>('.m-image-preview__nav--next')!
    expect(image.src).toContain('/b.png')
    expect(document.activeElement).toBe(close)
    expect(document.body.style.overflow).toBe('hidden')

    preview.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await nextTick()
    expect(image.getAttribute('src')).toBe('/a.png')
    preview.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    await nextTick()
    expect(image.getAttribute('src')).toBe('/b.png')

    nextButton.focus()
    nextButton.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(close)
    close.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(nextButton)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    expect(document.querySelector('.m-image-preview')).toBeFalsy()
    expect(document.body.style.overflow).toBe('')
    expect(document.activeElement).toBe(trigger)
    wrapper.unmount()
  })
})

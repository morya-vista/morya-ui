import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import MMenubar from './Menubar.vue'

enableAutoUnmount(afterEach)

describe('muMenubar', () => {
  it('opens one-level submenu and runs command', async () => {
    const command = vi.fn()
    const wrapper = mount(MMenubar, {
      props: {
        model: [
          { label: 'File', items: [{ label: 'Save', command }] },
          { label: 'Edit', command: vi.fn() },
        ],
        teleport: false,
      },
      attachTo: document.body,
    })
    const triggers = wrapper.findAll('.m-menubar__trigger')
    await triggers[0]!.trigger('click')
    expect(wrapper.find('.m-menubar__submenu').exists()).toBe(true)
    await wrapper.get('.m-menubar__subitem').trigger('click')
    expect(command).toHaveBeenCalledOnce()
    expect(wrapper.find('.m-menubar__submenu').exists()).toBe(false)
    wrapper.unmount()
  })

  it('teleports submenu to body by default', async () => {
    const wrapper = mount(MMenubar, {
      props: {
        model: [{ label: 'File', items: [{ label: 'Save' }] }],
      },
      attachTo: document.body,
    })
    await wrapper.find('.m-menubar__trigger').trigger('click')
    await nextTick()
    expect(document.body.querySelector('.m-menubar__submenu--teleported')).toBeTruthy()
    wrapper.unmount()
  })

  it('keeps teleported submenu interaction inside and closes on outside pointerdown', async () => {
    const wrapper = mount(MMenubar, {
      props: { model: [{ label: 'File', items: [{ label: 'Save' }] }] },
      attachTo: document.body,
    })
    await wrapper.get('.m-menubar__trigger').trigger('click')
    await nextTick()
    const submenu = document.body.querySelector<HTMLElement>('.m-menubar__submenu--teleported')!

    submenu.querySelector('button')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }))
    await nextTick()
    expect(document.body.querySelector('.m-menubar__submenu--teleported')).toBe(submenu)

    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }))
    await nextTick()
    expect(document.body.querySelector('.m-menubar__submenu--teleported')).toBeNull()
  })

  it('focuses the submenu owned by each instance', async () => {
    const first = mount(MMenubar, {
      props: { model: [{ label: 'First', items: [{ label: 'First child' }] }] },
      attachTo: document.body,
    })
    const second = mount(MMenubar, {
      props: { model: [{ label: 'Second', items: [{ label: 'Second child' }] }] },
      attachTo: document.body,
    })

    await first.get('.m-menubar').trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    await second.get('.m-menubar').trigger('keydown', { key: 'ArrowDown' })
    await nextTick()

    const panels = [...document.body.querySelectorAll<HTMLElement>('.m-menubar__submenu--teleported')]
    const secondPanel = panels.find((panel) => panel.textContent?.includes('Second child'))
    expect(panels).toHaveLength(2)
    expect(secondPanel?.contains(document.activeElement)).toBe(true)
  })

  it('marks selectedKey on a leaf command', async () => {
    const wrapper = mount(MMenubar, {
      props: { model: [{ label: 'Edit', command: vi.fn() }], selectedKey: 'Edit', teleport: false },
    })
    expect(wrapper.get('.m-menubar__trigger--selected').text()).toContain('Edit')
  })

  it('supports top-level arrows, submenu navigation and Escape', async () => {
    const save = vi.fn()
    const wrapper = mount(MMenubar, {
      attachTo: document.body,
      props: {
        teleport: false,
        model: [
          { label: 'File', items: [{ label: 'New' }, { label: 'Open', disabled: true }, { label: 'Save', command: save }] },
          { label: 'Edit', items: [{ label: 'Undo' }] },
        ],
      },
    })
    const triggers = () => wrapper.findAll('.m-menubar__trigger')
    expect(triggers()[0]!.attributes('tabindex')).toBe('0')
    expect(triggers()[1]!.attributes('tabindex')).toBe('-1')

    const nav = wrapper.get('.m-menubar')
    await nav.trigger('keydown', { key: 'ArrowRight' })
    expect(document.activeElement).toBe(triggers()[1]!.element)
    await nav.trigger('keydown', { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(triggers()[0]!.element)

    await nav.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    const submenu = () => wrapper.get('.m-menubar__submenu')
    const subitems = () => wrapper.findAll('.m-menubar__subitem')
    expect(document.activeElement).toBe(subitems()[0]!.element)

    await submenu().trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(subitems()[2]!.element)

    await submenu().trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(wrapper.text()).toContain('Undo')
    expect(document.activeElement).toBe(subitems()[0]!.element)

    await submenu().trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(wrapper.find('.m-menubar__submenu').exists()).toBe(false)
    expect(document.activeElement).toBe(triggers()[1]!.element)
    wrapper.unmount()
  })

  it('activates a submenu item with Enter', async () => {
    const save = vi.fn()
    const wrapper = mount(MMenubar, {
      attachTo: document.body,
      props: {
        teleport: false,
        model: [{ label: 'File', items: [{ label: 'Save', command: save }] }],
      },
    })
    const nav = wrapper.get('.m-menubar')
    await nav.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    await wrapper.get('.m-menubar__submenu').trigger('keydown', { key: 'Enter' })
    expect(save).toHaveBeenCalledOnce()
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ label: 'Save' })
    await nextTick()
    expect(wrapper.find('.m-menubar__submenu').exists()).toBe(false)
    wrapper.unmount()
  })
})
